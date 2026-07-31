// Contratos de entrada da API (zod). Falha rápido com mensagem clara.

import { z } from "zod";

export const fotoSchema = z.object({
  vista: z.string(),
  dataUrl: z.string().min(10),
  larguraPx: z.number().optional(),
  alturaPx: z.number().optional(),
  yaw: z.number().optional(),
});

export const saveSessionSchema = z.object({
  paciente: z.object({
    id: z.string().optional(),
    nome: z.string().default(""),
    sexo: z.string().default("outro"),
    etnia: z.string().default("nao_informado"),
    faixaEtaria: z.string().optional(),
    dataNascimento: z.string().optional(),
  }),
  consentVersion: z.string().optional(),
  /** id do consentimento dado antes do paciente ter id — amarra o consent ao pacienteId no save. */
  consentId: z.string().optional(),
  dpiaVersion: z.string().optional(),
  escalaMm: z.number().optional(),
  modelVersion: z.string().optional(),
  status: z.string().optional(),
  qaFrontal: z.unknown().optional(),
  qaPerfil: z.unknown().optional(),
  landmarks: z.unknown().optional(),
  metrics: z.unknown().optional(),
  edicoes: z.unknown().optional(),
  sugestoes: z.unknown().optional(),
  doseBtxU: z.number().optional(),
  doseAhMl: z.number().optional(),
  fotos: z.array(fotoSchema).default([]),
});
export type SaveSessionInput = z.infer<typeof saveSessionSchema>;

export const consentSchema = z.object({
  version: z.string(),
  biometrico: z.boolean(),
  naoDiagnostico: z.boolean(),
  // finalidades SEPARADAS e opcionais — default false garante que nenhuma vem pré-aceita
  armazenamentoFoto: z.boolean().optional().default(false),
  comparacaoLongitudinal: z.boolean().optional().default(false),
  laudo: z.boolean().optional().default(false),
  melhoriaModelo: z.boolean().optional().default(false),
  pacienteId: z.string().optional(),
});
export type ConsentInput = z.infer<typeof consentSchema>;

/** Serializa um valor para coluna String (JSON) do SQLite. */
export const toJson = (v: unknown): string | null => (v === undefined || v === null ? null : JSON.stringify(v));
export const fromJson = <T>(s: string | null): T | null => (s ? (JSON.parse(s) as T) : null);
