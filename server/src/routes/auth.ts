// Rotas de autenticação: login por e-mail/nome + senha (bcrypt) → JWT. Auditado e com
// limite anti-força-bruta. /auth/me devolve o profissional autenticado.

import { Router, type Response } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { appendAudit } from "../audit";
import {
  type AuthedRequest,
  type Role,
  SESSION_COOKIE,
  clearCookieOptions,
  hashPassword,
  loginThrottle,
  registerFailure,
  registerSuccess,
  requireAuth,
  sessionCookieOptions,
  signToken,
  verifyPassword,
} from "../auth";

export const authRouter = Router();

const loginSchema = z.object({
  email: z.string().min(1).max(160), // aceita e-mail OU nome
  senha: z.string().min(1).max(200),
});

// Autocadastro público (SaaS): cria um profissional role "prof". role NUNCA vem do cliente
// (fixado no handler) — o usuário não escolhe ser admin. Exige aceite dos termos.
const signupSchema = z.object({
  nome: z.string().min(2).max(120),
  email: z.string().email().max(160),
  senha: z.string().min(8).max(200),
  aceiteTermos: z.literal(true, { errorMap: () => ({ message: "é preciso aceitar os termos" }) }),
});

// POST /auth/signup — cadastro público. Sai logado (mesmo shape do login), mas sem assinatura
// ativa (subscriptionStatus:"none") → o front leva ao checkout. Auditado. É público: montado
// no authRouter, que precede a barreira global requireAuth.
authRouter.post("/auth/signup", async (req: AuthedRequest, res: Response) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message ?? "dados inválidos (nome, e-mail e senha ≥8)";
    return res.status(400).json({ error: msg });
  }
  const { nome, email, senha } = parsed.data;
  const ident = email.trim().toLowerCase();

  // try/catch obrigatório: um erro do banco aqui (rota pública, async) viraria uma rejeição
  // não-tratada e derrubaria o processo inteiro. Sempre degradar com 500 limpo + auditar.
  try {
    const existe = await prisma.profissional.findUnique({ where: { email: ident } });
    if (existe) return res.status(409).json({ error: "já existe uma conta com esse e-mail" });

    const novo = await prisma.profissional.create({
      data: {
        nome: nome.trim(),
        email: ident,
        senhaHash: await hashPassword(senha),
        role: "prof", // FIXO — cliente nunca escolhe o papel
        ativo: true,
        subscriptionStatus: "none",
      },
    });
    await appendAudit({ action: "SIGNUP", dataType: "auth", profissionalId: novo.id, ip: req.ip });

    const token = signToken({ id: novo.id, nome: novo.nome, role: "prof", tv: novo.tokenVersion });
    // cookie HttpOnly = sede da sessão no browser (fora do JS). `token` no body segue por
    // compatibilidade com clientes antigos durante a transição.
    res.cookie(SESSION_COOKIE, token, sessionCookieOptions());
    return res.status(201).json({ token, user: { id: novo.id, nome: novo.nome, role: "prof", mustChangePw: novo.mustChangePw } });
  } catch (e) {
    await appendAudit({
      action: "SIGNUP",
      dataType: "auth",
      ip: req.ip,
      result: "FAILURE",
      failureReason: e instanceof Error ? e.message : "erro",
    }).catch(() => undefined);
    return res.status(500).json({ error: "erro ao criar conta" });
  }
});

authRouter.post("/auth/login", async (req: AuthedRequest, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "informe e-mail e senha" });
  const { email, senha } = parsed.data;
  const ident = email.trim().toLowerCase();
  const throttleKey = `${req.ip}:${ident}`;

  const gate = await loginThrottle(throttleKey);
  if (!gate.allowed) {
    return res.status(429).json({ error: `muitas tentativas — tente em ${gate.retryInS}s` });
  }

  // try/catch obrigatório: erro do banco numa rota pública async derrubaria o processo inteiro.
  try {
    // identifica por e-mail (único) ou pelo nome
    const prof =
      (await prisma.profissional.findUnique({ where: { email: ident } })) ??
      (await prisma.profissional.findFirst({ where: { nome: email.trim() } }));

    const ok = prof?.senhaHash ? await verifyPassword(senha, prof.senhaHash) : false;
    if (!prof || !ok) {
      await registerFailure(throttleKey);
      await appendAudit({ action: "LOGIN_FAIL", dataType: "auth", ip: req.ip, result: "FAILURE", failureReason: "credenciais" });
      return res.status(401).json({ error: "credenciais inválidas" });
    }
    if (!prof.ativo) {
      await registerFailure(throttleKey);
      await appendAudit({ action: "LOGIN_FAIL", dataType: "auth", profissionalId: prof.id, ip: req.ip, result: "FAILURE", failureReason: "conta_desativada" });
      return res.status(403).json({ error: "conta desativada — fale com o administrador" });
    }
    // Travas do BETA-TESTER (acesso de avaliação): prazo vencido e vínculo de IP. As mesmas
    // checagens repetem POR REQUEST no requireAuth (o JWT dura 12h — o login sozinho não basta).
    if (prof.betaTester) {
      if (prof.betaExpiraEm && prof.betaExpiraEm.getTime() <= Date.now()) {
        await registerFailure(throttleKey);
        await appendAudit({ action: "LOGIN_FAIL", dataType: "auth", profissionalId: prof.id, ip: req.ip, result: "FAILURE", failureReason: "beta_expirado" });
        return res.status(403).json({ error: "Acesso de avaliação expirado" });
      }
      if (prof.betaIpFixado && prof.betaIpFixado !== req.ip) {
        await registerFailure(throttleKey);
        await appendAudit({ action: "LOGIN_FAIL", dataType: "auth", profissionalId: prof.id, ip: req.ip, result: "FAILURE", failureReason: "beta_ip_divergente" });
        return res.status(403).json({ error: "Este acesso de avaliação está vinculado a outro dispositivo/rede" });
      }
    }

    await registerSuccess(throttleKey);
    // Beta-tester sem IP fixado: o PRIMEIRO login bem-sucedido amarra a conta a este IP.
    // Fora do catch de best-effort de propósito — se a fixação falhar, o login falha junto
    // (não pode existir sessão beta sem o vínculo de IP gravado).
    if (prof.betaTester && !prof.betaIpFixado && req.ip) {
      await prisma.profissional.update({ where: { id: prof.id }, data: { betaIpFixado: req.ip } });
    }
    await prisma.profissional.update({ where: { id: prof.id }, data: { ultimoLogin: new Date() } }).catch(() => undefined);
    await appendAudit({ action: "LOGIN", dataType: "auth", profissionalId: prof.id, ip: req.ip });

    const role = (prof.role as Role) ?? "prof";
    const token = signToken({ id: prof.id, nome: prof.nome, role, tv: prof.tokenVersion });
    // cookie HttpOnly = sede da sessão no browser (fora do JS). `token` no body segue por
    // compatibilidade com clientes antigos durante a transição.
    res.cookie(SESSION_COOKIE, token, sessionCookieOptions());
    return res.json({ token, user: { id: prof.id, nome: prof.nome, role, mustChangePw: prof.mustChangePw } });
  } catch (e) {
    await appendAudit({
      action: "LOGIN_FAIL",
      dataType: "auth",
      ip: req.ip,
      result: "FAILURE",
      failureReason: e instanceof Error ? e.message : "erro",
    }).catch(() => undefined);
    return res.status(500).json({ error: "erro ao autenticar" });
  }
});

authRouter.get("/auth/me", requireAuth, (req: AuthedRequest, res: Response) => {
  return res.json({ user: req.user });
});

// Logout: apaga o cookie de sessão. Público de propósito — apagar o cookie nunca deve depender
// de o JWT ainda estar válido. Sessões antigas por Authorization header expiram sozinhas (12h).
authRouter.post("/auth/logout", (_req: AuthedRequest, res: Response) => {
  res.clearCookie(SESSION_COOKIE, clearCookieOptions());
  return res.json({ ok: true });
});

// Troca de senha pelo próprio profissional (também encerra a senha provisória do admin).
// requireAuth inline porque o authRouter é montado ANTES da barreira global de auth.
const changeSchema = z.object({ senhaAtual: z.string().min(1).max(200), novaSenha: z.string().min(8).max(200) });
authRouter.post("/auth/change-password", requireAuth, async (req: AuthedRequest, res: Response) => {
  const parsed = changeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "senha nova precisa ter ≥8 caracteres" });
  const id = req.prof!;
  const prof = await prisma.profissional.findUnique({ where: { id } });
  const ok = prof?.senhaHash ? await verifyPassword(parsed.data.senhaAtual, prof.senhaHash) : false;
  if (!prof || !ok) return res.status(401).json({ error: "senha atual incorreta" });
  await prisma.profissional.update({
    where: { id },
    data: { senhaHash: await hashPassword(parsed.data.novaSenha), mustChangePw: false },
  });
  // troca de senha de um admin conta como rotação de credencial (sinaliza no boot/admin que
  // a senha-seed já foi trocada — mais simples e robusto que hardcodar o e-mail do seed).
  if ((prof.role as Role) === "admin") {
    await prisma.systemState.upsert({
      where: { id: "singleton" },
      update: { credenciaisRotacionadasEm: new Date() },
      create: { id: "singleton", credenciaisRotacionadasEm: new Date() },
    });
  }
  await appendAudit({ action: "PASSWORD_CHANGE", dataType: "auth", profissionalId: id, ip: req.ip });
  return res.json({ ok: true });
});
