// Perfil do PRÓPRIO profissional logado (identidade da clínica que marca o laudo PDF).
// Sempre opera sobre req.user.id — um profissional nunca lê/edita o perfil de outro.
// O logo é a marca pública da clínica (não dado de paciente) → data URL base64 inline.

import { Router, type Response } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { appendAudit } from "../audit";
import type { AuthedRequest } from "../auth";

export const perfilRouter = Router();

// Campos de branding devolvidos ao cliente (nunca inclui senhaHash nem nada sensível).
const PERFIL_FIELDS = {
  nomeClinica: true,
  cnpj: true,
  responsavelTecnico: true,
  registroConselho: true,
  telefone: true,
  endereco: true,
  emailContato: true,
  logoDataUrl: true,
  perfilCompletoEm: true,
} as const;

// Data URL base64 tem ~33% de overhead → 500KB de string ≈ 375KB de imagem. Suficiente
// para um logo (o cliente ainda reduz para ~256px antes de enviar). Acima disso é erro
// do usuário (logo enorme) → 400 com mensagem clara, em vez de estourar o corpo da request.
const MAX_LOGO_CHARS = 500 * 1024;

const logoSchema = z
  .string()
  .max(MAX_LOGO_CHARS, "logo muito grande (máx. ~500KB) — reduza a imagem")
  .regex(/^data:image\/(png|jpeg|jpg|webp|gif);base64,/, "logo precisa ser uma imagem (data URL)");

// Todos os campos são opcionais/nuláveis (perfil aditivo). String vazia é normalizada para
// null no handler (limpar um campo). `nullable()` permite o cliente zerar o logo enviando null.
const perfilSchema = z.object({
  nomeClinica: z.string().max(160).optional(),
  cnpj: z.string().max(40).optional(),
  responsavelTecnico: z.string().max(160).optional(),
  registroConselho: z.string().max(60).optional(),
  telefone: z.string().max(60).optional(),
  endereco: z.string().max(240).optional(),
  emailContato: z.string().max(160).optional(),
  logoDataUrl: logoSchema.nullish(),
});

/** "" ou undefined → null (limpa o campo); string com conteúdo → trim. */
function normalize(v: string | null | undefined): string | null {
  if (v === undefined || v === null) return null;
  const t = v.trim();
  return t.length > 0 ? t : null;
}

// GET /me/perfil — perfil do profissional logado.
perfilRouter.get("/me/perfil", async (req: AuthedRequest, res: Response) => {
  const perfil = await prisma.profissional.findUnique({
    where: { id: req.user!.id },
    select: PERFIL_FIELDS,
  });
  if (!perfil) return res.status(404).json({ error: "profissional não encontrado" });
  return res.json(perfil);
});

// PUT /me/perfil — salva o perfil do profissional logado (só o PRÓPRIO, via req.user.id).
perfilRouter.put("/me/perfil", async (req: AuthedRequest, res: Response) => {
  const parsed = perfilSchema.safeParse(req.body);
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message ?? "dados de perfil inválidos";
    return res.status(400).json({ error: msg });
  }
  const id = req.user!.id;
  const p = parsed.data;

  const dados = {
    nomeClinica: normalize(p.nomeClinica),
    cnpj: normalize(p.cnpj),
    responsavelTecnico: normalize(p.responsavelTecnico),
    registroConselho: normalize(p.registroConselho),
    telefone: normalize(p.telefone),
    endereco: normalize(p.endereco),
    emailContato: normalize(p.emailContato),
    // logoDataUrl já validado como data URL de imagem (ou null para limpar).
    logoDataUrl: p.logoDataUrl ?? null,
  };

  // "perfil mínimo preenchido" = tem nome da clínica OU responsável técnico. Só então
  // marcamos perfilCompletoEm (1ª vez) — é o que decide se o onboarding para de aparecer.
  const temMinimo = Boolean(dados.nomeClinica || dados.responsavelTecnico);
  const atual = await prisma.profissional.findUnique({
    where: { id },
    select: { perfilCompletoEm: true },
  });
  const marcarCompleto = temMinimo && !atual?.perfilCompletoEm;

  const atualizado = await prisma.profissional.update({
    where: { id },
    data: {
      ...dados,
      ...(marcarCompleto ? { perfilCompletoEm: new Date() } : {}),
    },
    select: PERFIL_FIELDS,
  });

  await appendAudit({
    action: "ADMIN_UPDATE_PROF",
    dataType: "perfil_clinica",
    profissionalId: id,
    purpose: "self",
    ip: req.ip,
  });

  return res.json(atualizado);
});
