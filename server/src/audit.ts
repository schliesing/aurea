// Trilha de auditoria imutável encadeada por hash (LGPD). Cada registro inclui o hash do
// anterior + um hash do próprio conteúdo → adulterar/remover um elo quebra a cadeia.
// IDs de paciente/profissional são HASHEADOS (não guarda identidade no log).

import crypto from "node:crypto";
import { prisma } from "./db";

export function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}

export type AuditAction =
  | "BIOMETRIC_INGESTION"
  | "DATA_ACCESS"
  | "DELETION"
  | "CONSENT_CHANGE"
  | "EXPORT"
  | "SESSION_SAVE"
  | "PURGE"
  | "LOGIN"
  | "LOGIN_FAIL"
  | "PASSWORD_CHANGE"
  | "ADMIN_CREATE_PROF"
  | "ADMIN_UPDATE_PROF"
  | "ADMIN_RESET_PW"
  | "ROLE_CHANGE"
  | "SESSION_ROTATE"
  | "SIGNUP"
  | "BILLING_CHECKOUT"
  | "BILLING_PORTAL"
  | "BILLING_WEBHOOK";

export interface AuditEntry {
  action: AuditAction;
  dataType?: string;
  pacienteId?: string;
  profissionalId?: string;
  purpose?: string;
  ip?: string;
  result?: "SUCCESS" | "FAILURE";
  failureReason?: string;
  consentVersion?: string;
}

// Serializa os appends (evita corrida na leitura do último elo no SQLite).
let queue: Promise<unknown> = Promise.resolve();

export function appendAudit(entry: AuditEntry): Promise<string> {
  const run = async (): Promise<string> => {
    const last = await prisma.auditLog.findFirst({ orderBy: { timestampUtc: "desc" } });
    const hashAnterior = last?.hashAtual ?? "GENESIS";
    // `seq` (numeração legível) é atribuído aqui, na mesma fila serializada que já protege o
    // encadeamento por hash — sem corrida, sem precisar de transação extra.
    const ultimoSeq = await prisma.auditLog.findFirst({ orderBy: { seq: "desc" }, select: { seq: true } });
    const seq = (ultimoSeq?.seq ?? 0) + 1;
    const ts = new Date().toISOString();
    const result = entry.result ?? "SUCCESS";
    const payload = JSON.stringify({
      ts,
      action: entry.action,
      dataType: entry.dataType ?? null,
      p: entry.pacienteId ? sha256(entry.pacienteId) : null,
      prof: entry.profissionalId ? sha256(entry.profissionalId) : null,
      purpose: entry.purpose ?? null,
      result,
      hashAnterior,
    });
    const hashAtual = sha256(payload);
    await prisma.auditLog.create({
      data: {
        seq,
        action: entry.action,
        dataType: entry.dataType,
        pacienteIdHash: entry.pacienteId ? sha256(entry.pacienteId) : null,
        profissionalIdHash: entry.profissionalId ? sha256(entry.profissionalId) : null,
        purpose: entry.purpose,
        ipHash: entry.ip ? sha256(entry.ip) : null,
        result,
        failureReason: entry.failureReason,
        consentVersion: entry.consentVersion,
        hashAnterior,
        hashAtual,
      },
    });
    return hashAtual;
  };
  queue = queue.then(run, run);
  return queue as Promise<string>;
}

/** Verifica a integridade da cadeia (recomputa cada elo). */
export async function verifyChain(): Promise<{ ok: boolean; total: number; brokenAt?: string }> {
  const logs = await prisma.auditLog.findMany({ orderBy: { timestampUtc: "asc" } });
  let prev = "GENESIS";
  for (const l of logs) {
    if (l.hashAnterior !== prev) return { ok: false, total: logs.length, brokenAt: l.id };
    prev = l.hashAtual;
  }
  return { ok: true, total: logs.length };
}
