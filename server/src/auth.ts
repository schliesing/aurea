// Autenticação real: senha com bcrypt + sessão por JWT (assinado com JWT_SECRET, fora do
// código). Substitui o token compartilhado do MVP. RBAC simples por papel (admin/prof/view):
// view = só leitura (apresentação), prof = uso clínico, admin = gestão. ⚠️ pacientes reais
// exigem HTTPS (já há) + rotação de segredo + criação de profissionais pelo admin.

import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { NextFunction, Request, Response } from "express";
import { prisma } from "./db";
import { hasAsaasBilling } from "./asaas";

export type Role = "admin" | "prof" | "view";

export interface AuthUser {
  id: string;
  nome: string;
  role: Role;
  tv: number; // tokenVersion no momento da emissão (revogação por rotação)
}

export interface AuthedRequest extends Request {
  prof?: string;
  user?: AuthUser;
  // marcado pelo requireAuth quando a conta é beta-tester — o betaMonitor (middleware de
  // monitoramento) lê daqui sem precisar de outra ida ao banco.
  betaTester?: boolean;
}

function secret(): string {
  const s = process.env.JWT_SECRET ?? "";
  if (s.length < 32) throw new Error("JWT_SECRET ausente/curto (≥32 chars).");
  return s;
}

export async function hashPassword(senha: string): Promise<string> {
  return bcrypt.hash(senha, 11);
}

export async function verifyPassword(senha: string, hash: string): Promise<boolean> {
  return bcrypt.compare(senha, hash);
}

export function signToken(u: AuthUser): string {
  return jwt.sign({ nome: u.nome, role: u.role, tv: u.tv }, secret(), { subject: u.id, expiresIn: "12h" });
}

export function verifyToken(token: string): AuthUser | null {
  try {
    const p = jwt.verify(token, secret()) as { sub: string; nome: string; role: Role; tv?: number };
    if (!p.sub || !p.role) return null;
    return { id: p.sub, nome: p.nome, role: p.role, tv: p.tv ?? 0 };
  } catch {
    return null;
  }
}

/** Nome do cookie HttpOnly que carrega o JWT de sessão. */
export const SESSION_COOKIE = "scanner_token";

/** Lê UM cookie do header `Cookie` sem depender de cookie-parser (o backend é minimalista). */
function readCookie(req: Request, name: string): string {
  const raw = req.headers.cookie;
  if (!raw) return "";
  for (const part of raw.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) return decodeURIComponent(part.slice(eq + 1).trim());
  }
  return "";
}

// Ordem de precedência: Authorization Bearer > cookie de sessão > x-api-token. O Bearer vem
// primeiro para não quebrar sessões antigas (localStorage) durante a transição; o cookie é o
// caminho novo (o front deixa de guardar o JWT em JS).
function bearer(req: Request): string {
  const header = req.header("authorization") ?? "";
  if (header.startsWith("Bearer ")) return header.slice(7);
  const cookie = readCookie(req, SESSION_COOKIE);
  if (cookie) return cookie;
  return req.header("x-api-token") ?? "";
}

const cookieSecure = (): boolean => (process.env.DEPLOY_ENV ?? "development") === "production";

/** Opções do cookie de sessão. HttpOnly tira o JWT do alcance do JS (mitiga roubo por XSS, que
 *  é o problema do localStorage). SameSite=Strict + same-origin cobrem o CSRF sem token dedicado.
 *  `secure` só em produção (o proxy de dev roda em http). */
export function sessionCookieOptions(): {
  httpOnly: true;
  secure: boolean;
  sameSite: "strict";
  maxAge: number;
  path: string;
} {
  return {
    httpOnly: true,
    secure: cookieSecure(),
    sameSite: "strict",
    maxAge: 12 * 60 * 60 * 1000, // 12h — alinhado ao expiresIn do JWT
    path: "/",
  };
}

/** Opções para apagar o cookie (precisam casar path/sameSite/secure com o que foi setado). */
export function clearCookieOptions(): { httpOnly: true; secure: boolean; sameSite: "strict"; path: string } {
  return { httpOnly: true, secure: cookieSecure(), sameSite: "strict", path: "/" };
}

/**
 * Exige um JWT válido E confirma no banco que a conta segue ativa e que a versão do token
 * bate com a atual (rotação de sessão = bump do tokenVersion revoga JWTs antigos na hora).
 * Uma consulta indexada por id por request — aceitável na escala clínica e dá revogação real.
 */
export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const u = verifyToken(bearer(req));
  if (!u) {
    res.status(401).json({ error: "não autenticado" });
    return;
  }
  try {
    const prof = await prisma.profissional.findUnique({
      where: { id: u.id },
      select: {
        ativo: true,
        role: true,
        nome: true,
        tokenVersion: true,
        betaTester: true,
        betaExpiraEm: true,
        betaIpFixado: true,
      },
    });
    if (!prof || !prof.ativo || prof.tokenVersion !== u.tv) {
      res.status(401).json({ error: "sessão revogada" });
      return;
    }
    // Beta-tester: as travas do login precisam valer POR REQUEST também — o JWT dura 12h,
    // então sem isto uma conta expirada (ou um token levado pra outra rede) seguiria usável
    // até o token vencer.
    if (prof.betaTester) {
      if (prof.betaExpiraEm && prof.betaExpiraEm.getTime() <= Date.now()) {
        res.status(401).json({ error: "Acesso de avaliação expirado" });
        return;
      }
      if (prof.betaIpFixado && prof.betaIpFixado !== req.ip) {
        res.status(403).json({ error: "Este acesso de avaliação está vinculado a outro dispositivo/rede" });
        return;
      }
    }
    // reflete papel/nome atuais (caso o admin tenha mudado a função do profissional)
    req.user = { id: u.id, nome: prof.nome, role: prof.role as Role, tv: u.tv };
    req.prof = u.id;
    req.betaTester = prof.betaTester;
    next();
  } catch {
    res.status(500).json({ error: "erro de autenticação" });
  }
}

/** Exige um dos papéis informados (RBAC). Usar depois de requireAuth. */
export function requireRole(...roles: Role[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user || !roles.includes(req.user.role)) {
      res.status(403).json({ error: "sem permissão para esta ação" });
      return;
    }
    next();
  };
}

/** Status de assinatura que liberam uso clínico. */
const ACTIVE_SUB_STATUSES = new Set(["active", "trialing"]);

/**
 * Trava de assinatura para as rotas de ESCRITA clínica. Liberada quando:
 *  - o billing não está configurado (`!hasBilling()`) — modo dev/pré-lançamento não bloqueia
 *    NINGUÉM (é a REGRA DE OURO: sem chaves do Stripe, tudo funciona como hoje);
 *  - o usuário é admin (o dono/operador nunca é barrado por assinatura);
 *  - a assinatura do profissional está `active` ou `trialing` (lido FRESCO do banco, não do JWT).
 * Caso contrário → 402 com `needsSubscription:true` (o front leva pro checkout).
 * Usar SEMPRE depois de requireAuth. NÃO aplicar em admin/billing/auth.
 */
export async function requireActiveSubscription(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  // Sem billing configurado: não bloqueia nada (pré-lançamento). Nem toca no banco.
  if (!hasAsaasBilling()) {
    next();
    return;
  }
  if (req.user?.role === "admin") {
    next();
    return;
  }
  try {
    const prof = await prisma.profissional.findUnique({
      where: { id: req.user!.id },
      select: { subscriptionStatus: true },
    });
    if (prof && prof.subscriptionStatus && ACTIVE_SUB_STATUSES.has(prof.subscriptionStatus)) {
      next();
      return;
    }
    res.status(402).json({ error: "assinatura inativa", needsSubscription: true });
  } catch {
    res.status(500).json({ error: "erro ao verificar assinatura" });
  }
}

// ===== Anti-força-bruta: limite de tentativas por IP+identificador (PERSISTENTE) =====
// Antes era um Map em memória: zerava a cada restart do processo e não sobrevivia a deploy.
// Agora persiste em SQLite (tabela LoginAttempt) — um reinício não "perdoa" quem estava a
// caminho do bloqueio. Leitura-então-escrita não é atômica, mas na escala clínica (poucos
// logins concorrentes) a corrida é inócua: no pior caso conta uma tentativa a menos.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_TRIES = 5;
const BLOCK_MS = 15 * 60 * 1000;

export async function loginThrottle(keyStr: string): Promise<{ allowed: boolean; retryInS?: number }> {
  const now = Date.now();
  const a = await prisma.loginAttempt.findUnique({ where: { key: keyStr } });
  if (a?.blockedUntil && a.blockedUntil.getTime() > now) {
    return { allowed: false, retryInS: Math.ceil((a.blockedUntil.getTime() - now) / 1000) };
  }
  return { allowed: true };
}

export async function registerFailure(keyStr: string): Promise<void> {
  const now = new Date();
  const a = await prisma.loginAttempt.findUnique({ where: { key: keyStr } });
  // sem registro, ou janela de 15min expirada → recomeça a contagem em 1
  if (!a || now.getTime() - a.firstAt.getTime() > WINDOW_MS) {
    await prisma.loginAttempt.upsert({
      where: { key: keyStr },
      update: { count: 1, firstAt: now, blockedUntil: null },
      create: { key: keyStr, count: 1, firstAt: now },
    });
    return;
  }
  const count = a.count + 1;
  const blockedUntil = count >= MAX_TRIES ? new Date(now.getTime() + BLOCK_MS) : a.blockedUntil;
  await prisma.loginAttempt.update({ where: { key: keyStr }, data: { count, blockedUntil } });
}

export async function registerSuccess(keyStr: string): Promise<void> {
  await prisma.loginAttempt.deleteMany({ where: { key: keyStr } });
}

/** Remove entradas de rate-limit já expiradas (janela vencida e sem bloqueio ativo).
 *  Chamado pelo job de purga para a tabela não crescer indefinidamente. */
export async function purgeExpiredLoginAttempts(): Promise<number> {
  const now = new Date();
  const windowCutoff = new Date(now.getTime() - WINDOW_MS);
  const r = await prisma.loginAttempt.deleteMany({
    where: {
      firstAt: { lt: windowCutoff },
      OR: [{ blockedUntil: null }, { blockedUntil: { lt: now } }],
    },
  });
  return r.count;
}
