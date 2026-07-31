// Telemetria de uso/resultado (Fase 4 — instrumentação p/ validação). Recebe eventos AGREGÁVEIS,
// SEM PII de paciente. É best-effort: nunca derruba o fluxo clínico (degrada em silêncio). Fica
// atrás da barreira global de auth, mas NÃO exige assinatura (medir não pode depender de billing).

import { Router, type Response } from "express";
import { z } from "zod";
import { prisma } from "../db";
import type { AuthedRequest } from "../auth";

export const telemetriaRouter = Router();

const TIPOS = [
  "sessao_iniciada",
  "analise_concluida",
  "laudo_emitido",
  "apresentacao_aberta",
  "simulacao_usada",
  "captura_repetida",
  "sessao_abandonada",
] as const;

// `dados`: objeto RASO de primitivos — números, booleanos ou strings curtas (ex.: modo, resolução).
// Limite de campos + tamanho de string barram acidentalmente jogar PII aqui. NUNCA nome/foto/id de paciente.
const dadosSchema = z
  .record(z.union([z.number(), z.boolean(), z.string().max(40)]))
  .refine((o) => Object.keys(o).length <= 12, "dados: no máximo 12 campos")
  .optional();

const eventoSchema = z.object({
  tipo: z.enum(TIPOS),
  dados: dadosSchema,
});

telemetriaRouter.post("/telemetria", async (req: AuthedRequest, res: Response) => {
  const parsed = eventoSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "evento inválido" });
  try {
    await prisma.telemetriaEvento.create({
      data: {
        tipo: parsed.data.tipo,
        dados: parsed.data.dados ? JSON.stringify(parsed.data.dados) : null,
        profissionalId: req.prof ?? null,
      },
    });
    return res.status(202).json({ ok: true });
  } catch {
    // telemetria JAMAIS derruba o uso clínico — aceita e segue
    return res.status(202).json({ ok: false });
  }
});
