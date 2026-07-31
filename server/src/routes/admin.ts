// Rotas administrativas (somente papel "admin"): gestão de profissionais (criar, editar
// papel/nome, ativar/desativar, resetar senha), ROTAÇÃO de sessões (bump do tokenVersion
// invalida os JWTs na hora) e visão da trilha de auditoria. Tudo auditado e hash-encadeado.

import { Router, type Response } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { appendAudit, sha256, verifyChain, type AuditAction } from "../audit";
import { type AuthedRequest, type Role, hashPassword, requireRole } from "../auth";

const AUDIT_ACTIONS = [
  "BIOMETRIC_INGESTION",
  "DATA_ACCESS",
  "DELETION",
  "CONSENT_CHANGE",
  "EXPORT",
  "SESSION_SAVE",
  "PURGE",
  "LOGIN",
  "LOGIN_FAIL",
  "PASSWORD_CHANGE",
  "ADMIN_CREATE_PROF",
  "ADMIN_UPDATE_PROF",
  "ADMIN_RESET_PW",
  "ROLE_CHANGE",
  "SESSION_ROTATE",
  "SIGNUP",
  "BILLING_CHECKOUT",
  "BILLING_PORTAL",
  "BILLING_WEBHOOK",
] as const satisfies readonly AuditAction[];

export const adminRouter = Router();

const ROLES = ["admin", "prof", "view"] as const;

/** Projeção segura do profissional (nunca devolve o hash da senha). */
function publicProf(p: {
  id: string;
  nome: string;
  email: string | null;
  role: string;
  ativo: boolean;
  mustChangePw: boolean;
  ultimoLogin: Date | null;
  criadoEm: Date;
  _count?: { pacientes: number; sessoes: number };
}) {
  return {
    id: p.id,
    nome: p.nome,
    email: p.email,
    role: p.role as Role,
    ativo: p.ativo,
    mustChangePw: p.mustChangePw,
    ultimoLogin: p.ultimoLogin,
    criadoEm: p.criadoEm,
    pacientes: p._count?.pacientes ?? 0,
    sessoes: p._count?.sessoes ?? 0,
  };
}

// todas as rotas exigem papel admin
adminRouter.use(requireRole("admin"));

// GET /admin/profissionais — lista todos
adminRouter.get("/admin/profissionais", async (req: AuthedRequest, res: Response) => {
  const profs = await prisma.profissional.findMany({
    orderBy: { criadoEm: "asc" },
    include: { _count: { select: { pacientes: true, sessoes: true } } },
  });
  await appendAudit({ action: "DATA_ACCESS", dataType: "lista_profissionais", profissionalId: req.prof, ip: req.ip });
  return res.json(profs.map(publicProf));
});

const createSchema = z.object({
  nome: z.string().min(2).max(120),
  email: z.string().email().max(160),
  role: z.enum(ROLES).default("prof"),
  senha: z.string().min(8).max(200),
});

// POST /admin/profissionais — cria um profissional (senha provisória → troca no 1º acesso)
adminRouter.post("/admin/profissionais", async (req: AuthedRequest, res: Response) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "dados inválidos (nome, e-mail e senha ≥8)" });
  const { nome, email, role, senha } = parsed.data;
  const ident = email.trim().toLowerCase();

  const existe = await prisma.profissional.findUnique({ where: { email: ident } });
  if (existe) return res.status(409).json({ error: "já existe profissional com esse e-mail" });

  const novo = await prisma.profissional.create({
    data: { nome: nome.trim(), email: ident, role, senhaHash: await hashPassword(senha), mustChangePw: true },
    include: { _count: { select: { pacientes: true, sessoes: true } } },
  });
  await appendAudit({ action: "ADMIN_CREATE_PROF", dataType: "profissional", profissionalId: req.prof, purpose: novo.id, ip: req.ip });
  return res.status(201).json(publicProf(novo));
});

const updateSchema = z.object({
  nome: z.string().min(2).max(120).optional(),
  role: z.enum(ROLES).optional(),
  ativo: z.boolean().optional(),
});

// PATCH /admin/profissionais/:id — nome, papel e ativo. Protege o último admin ativo.
adminRouter.patch("/admin/profissionais/:id", async (req: AuthedRequest, res: Response) => {
  const parsed = updateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "dados inválidos" });
  const alvo = await prisma.profissional.findUnique({ where: { id: req.params.id } });
  if (!alvo) return res.status(404).json({ error: "profissional não encontrado" });

  // trava de segurança: não deixar o sistema ficar sem nenhum admin ativo
  const rebaixaOuDesativa =
    (parsed.data.role && parsed.data.role !== "admin" && alvo.role === "admin") ||
    (parsed.data.ativo === false && alvo.ativo);
  if (rebaixaOuDesativa && alvo.role === "admin") {
    const adminsAtivos = await prisma.profissional.count({ where: { role: "admin", ativo: true } });
    if (adminsAtivos <= 1) return res.status(409).json({ error: "não dá para remover o único administrador ativo" });
  }

  const trocouPapel = parsed.data.role && parsed.data.role !== alvo.role;
  const atualizado = await prisma.profissional.update({
    where: { id: alvo.id },
    data: {
      ...(parsed.data.nome ? { nome: parsed.data.nome.trim() } : {}),
      ...(parsed.data.role ? { role: parsed.data.role } : {}),
      ...(parsed.data.ativo !== undefined ? { ativo: parsed.data.ativo } : {}),
      // mudar papel/desativar também rotaciona a sessão do alvo (efeito imediato)
      ...(trocouPapel || parsed.data.ativo === false ? { tokenVersion: { increment: 1 } } : {}),
    },
    include: { _count: { select: { pacientes: true, sessoes: true } } },
  });
  await appendAudit({
    action: trocouPapel ? "ROLE_CHANGE" : "ADMIN_UPDATE_PROF",
    dataType: "profissional",
    profissionalId: req.prof,
    purpose: alvo.id,
    ip: req.ip,
  });
  return res.json(publicProf(atualizado));
});

const senhaSchema = z.object({ senha: z.string().min(8).max(200) });

// POST /admin/profissionais/:id/senha — admin reseta a senha (provisória) e rotaciona a sessão
adminRouter.post("/admin/profissionais/:id/senha", async (req: AuthedRequest, res: Response) => {
  const parsed = senhaSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "senha precisa ter ≥8 caracteres" });
  const alvo = await prisma.profissional.findUnique({ where: { id: req.params.id } });
  if (!alvo) return res.status(404).json({ error: "profissional não encontrado" });
  await prisma.profissional.update({
    where: { id: alvo.id },
    data: { senhaHash: await hashPassword(parsed.data.senha), mustChangePw: true, tokenVersion: { increment: 1 } },
  });
  await appendAudit({ action: "ADMIN_RESET_PW", dataType: "profissional", profissionalId: req.prof, purpose: alvo.id, ip: req.ip });
  return res.json({ ok: true });
});

// POST /admin/profissionais/:id/rotacionar — invalida só as sessões desse profissional
adminRouter.post("/admin/profissionais/:id/rotacionar", async (req: AuthedRequest, res: Response) => {
  const alvo = await prisma.profissional.findUnique({ where: { id: req.params.id } });
  if (!alvo) return res.status(404).json({ error: "profissional não encontrado" });
  await prisma.profissional.update({ where: { id: alvo.id }, data: { tokenVersion: { increment: 1 } } });
  await appendAudit({ action: "SESSION_ROTATE", dataType: "profissional", profissionalId: req.prof, purpose: alvo.id, ip: req.ip });
  return res.json({ ok: true });
});

// POST /admin/rotacionar-sessoes — rotação GLOBAL: desloga todo mundo (o admin segue logado
// pois a própria sessão dele também é renovada? não: ele cai junto — re-login obrigatório).
adminRouter.post("/admin/rotacionar-sessoes", async (req: AuthedRequest, res: Response) => {
  const r = await prisma.profissional.updateMany({ data: { tokenVersion: { increment: 1 } } });
  await appendAudit({ action: "SESSION_ROTATE", dataType: "todos", profissionalId: req.prof, purpose: "global", ip: req.ip });
  return res.json({ ok: true, profissionais: r.count });
});

// GET /admin/security-status — sinaliza se ainda está com credencial padrão em produção
// (visibilidade apenas; não bloqueia nada). Ver SystemState.
adminRouter.get("/admin/security-status", async (_req: AuthedRequest, res: Response) => {
  const st = await prisma.systemState.findUnique({ where: { id: "singleton" } });
  return res.json({
    deployEnv: process.env.DEPLOY_ENV ?? "development",
    credenciaisRotacionadasEm: st?.credenciaisRotacionadasEm ?? null,
  });
});

// GET /admin/audit — integridade da cadeia + últimos eventos (somente metadados hasheados).
// Sem filtros: mantém o formato antigo (compatibilidade — "últimos 40"). Com qualquer filtro/
// paginação, devolve também `pagina`, `porPagina` e `total` da busca filtrada.
const auditQuerySchema = z.object({
  action: z.enum(AUDIT_ACTIONS).optional(),
  result: z.enum(["SUCCESS", "FAILURE"]).optional(),
  de: z.string().optional(), // ISO — filtra timestampUtc >= de
  ate: z.string().optional(), // ISO — filtra timestampUtc <= ate
  pacienteId: z.string().optional(), // UUID em claro — resolvido pro hash antes de filtrar
  pagina: z.coerce.number().int().min(1).default(1),
  porPagina: z.coerce.number().int().min(1).max(200).default(40),
});

adminRouter.get("/admin/audit", async (req: AuthedRequest, res: Response) => {
  const parsed = auditQuerySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: "parâmetros de busca inválidos" });
  const { action, result, de, ate, pacienteId, pagina, porPagina } = parsed.data;

  const where: Record<string, unknown> = {};
  if (action) where.action = action;
  if (result) where.result = result;
  if (pacienteId) where.pacienteIdHash = sha256(pacienteId);
  if (de || ate) {
    const range: { gte?: Date; lte?: Date } = {};
    if (de) range.gte = new Date(de);
    if (ate) range.lte = new Date(ate);
    where.timestampUtc = range;
  }

  const [integridade, total, recentes] = await Promise.all([
    verifyChain(),
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      orderBy: { timestampUtc: "desc" },
      skip: (pagina - 1) * porPagina,
      take: porPagina,
      select: { id: true, seq: true, timestampUtc: true, action: true, dataType: true, result: true },
    }),
  ]);
  return res.json({ integridade, recentes, pagina, porPagina, total });
});

// GET /admin/beta-atividade?dias=7 — monitoramento do BETA-TESTER: tudo que as contas de
// avaliação fizeram na janela (total, contagem por status HTTP e os últimos 200 eventos,
// mais recentes primeiro). Só metadados de request (método/rota/status/IP) — nunca corpo/foto.
adminRouter.get("/admin/beta-atividade", async (req: AuthedRequest, res: Response) => {
  const dias = Math.min(365, Math.max(1, Number(req.query.dias) || 7));
  const desde = new Date(Date.now() - dias * 24 * 60 * 60 * 1000);
  const where = { criadoEm: { gte: desde } };

  const [total, porStatusRaw, eventos] = await Promise.all([
    prisma.betaAtividade.count({ where }),
    prisma.betaAtividade.groupBy({ by: ["status"], where, _count: { _all: true } }),
    prisma.betaAtividade.findMany({ where, orderBy: { criadoEm: "desc" }, take: 200 }),
  ]);
  const porStatus: Record<string, number> = {};
  for (const g of porStatusRaw) porStatus[String(g.status)] = g._count._all;

  await appendAudit({ action: "DATA_ACCESS", dataType: "beta_atividade", profissionalId: req.prof, ip: req.ip });
  return res.json({ dias, total, porStatus, eventos });
});

// Resumo de TELEMETRIA (Fase 4 — instrumentação p/ validação): números agregados de uso/resultado
// nos últimos N dias. Sem PII de paciente (a telemetria só guarda métricas agregáveis).
adminRouter.get("/admin/telemetria", async (req: AuthedRequest, res: Response) => {
  const dias = Math.min(365, Math.max(1, Number(req.query.dias) || 30));
  const desde = new Date(Date.now() - dias * 24 * 60 * 60 * 1000);
  const eventos = await prisma.telemetriaEvento.findMany({
    where: { criadoEm: { gte: desde } },
    select: { tipo: true, dados: true },
  });
  const porTipo: Record<string, number> = {};
  const duracoes: number[] = [];
  for (const e of eventos) {
    porTipo[e.tipo] = (porTipo[e.tipo] ?? 0) + 1;
    if (e.dados && e.tipo === "laudo_emitido") {
      try {
        const d = JSON.parse(e.dados) as Record<string, unknown>;
        if (typeof d.duracaoMs === "number" && d.duracaoMs > 0) duracoes.push(d.duracaoMs);
      } catch {
        /* dado corrompido — ignora */
      }
    }
  }
  const tempoMedioConsultaMs = duracoes.length
    ? Math.round(duracoes.reduce((s, v) => s + v, 0) / duracoes.length)
    : null;
  const sessoes = porTipo["sessao_iniciada"] ?? 0;
  const laudos = porTipo["laudo_emitido"] ?? 0;
  return res.json({
    dias,
    total: eventos.length,
    porTipo,
    tempoMedioConsultaMs,
    // proxy de não-abandono: laudos emitidos / sessões iniciadas
    taxaConclusao: sessoes ? laudos / sessoes : null,
  });
});

// Relatório de VALIDAÇÃO (Fase 4 — a ferramenta que sustenta a validação clínica): distribuição das
// métricas-chave por grupo (sexo × etnia) sobre as sessões salvas. Revela a COBERTURA da coorte
// (n por grupo) e possível VIÉS (médias muito diferentes entre grupos, ou grupos sub-representados).
// A validação COMPLETA (coorte controlada, revisão por especialista, DPIA) é processo externo — isto
// dá os números objetivos sobre os dados que já existem.
type MetricsJson = {
  quintos?: { ratioAlar?: unknown; ratioFifth?: unknown };
  simetria?: { globalPct?: unknown };
  tercos?: { ratio2?: unknown };
};
const VALIDACAO_CHAVES = ["ratioAlar", "ratioFifth", "simetriaPct", "razaoTercos"] as const;

adminRouter.get("/admin/validacao", async (_req: AuthedRequest, res: Response) => {
  const sessoes = await prisma.sessao.findMany({
    where: { metrics: { not: null } },
    select: { metrics: true, paciente: { select: { sexo: true, etnia: true } } },
  });
  const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

  const grupos = new Map<string, { n: number; stats: Record<string, { s: number; s2: number; c: number }> }>();
  for (const sess of sessoes) {
    if (!sess.paciente || !sess.metrics) continue;
    let m: MetricsJson;
    try {
      m = JSON.parse(sess.metrics) as MetricsJson;
    } catch {
      continue;
    }
    const vals: Record<string, number | null> = {
      ratioAlar: num(m.quintos?.ratioAlar),
      ratioFifth: num(m.quintos?.ratioFifth),
      simetriaPct: num(m.simetria?.globalPct),
      razaoTercos: num(m.tercos?.ratio2),
    };
    const key = `${sess.paciente.sexo}/${sess.paciente.etnia}`;
    let g = grupos.get(key);
    if (!g) {
      g = { n: 0, stats: {} };
      grupos.set(key, g);
    }
    g.n += 1;
    for (const k of VALIDACAO_CHAVES) {
      const v = vals[k];
      if (v == null) continue;
      const st = g.stats[k] ?? { s: 0, s2: 0, c: 0 };
      st.s += v;
      st.s2 += v * v;
      st.c += 1;
      g.stats[k] = st;
    }
  }

  const resultado = [...grupos.entries()]
    .map(([grupo, g]) => {
      const metricas: Record<string, { media: number; desvio: number; n: number }> = {};
      for (const k of VALIDACAO_CHAVES) {
        const st = g.stats[k];
        if (st && st.c > 0) {
          const media = st.s / st.c;
          const varr = Math.max(0, st.s2 / st.c - media * media);
          metricas[k] = { media, desvio: Math.sqrt(varr), n: st.c };
        }
      }
      return { grupo, n: g.n, metricas };
    })
    .sort((a, b) => b.n - a.n);

  return res.json({ totalSessoes: sessoes.length, grupos: resultado });
});
