// Testes de src/audit.ts: appendAudit grava a cadeia hash-encadeada; verifyChain confirma
// integridade e detecta corrupção quando um elo é adulterado direto no banco.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { resetDb } from "./helpers/fixtures";

describe("audit", () => {
  let prisma: PrismaClient;
  let appendAudit: (entry: { action: string; dataType?: string; profissionalId?: string; result?: "SUCCESS" | "FAILURE" }) => Promise<string>;
  let verifyChain: () => Promise<{ ok: boolean; total: number; brokenAt?: string }>;

  beforeAll(async () => {
    const dbMod = await import("../src/db");
    const auditMod = await import("../src/audit");
    prisma = dbMod.prisma;
    appendAudit = auditMod.appendAudit as typeof appendAudit;
    verifyChain = auditMod.verifyChain;
  });

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await resetDb(prisma);
    await prisma.$disconnect();
  });

  it("verifyChain de uma cadeia vazia é íntegra (ok=true, total=0)", async () => {
    const result = await verifyChain();
    expect(result.ok).toBe(true);
    expect(result.total).toBe(0);
  });

  it("grava algumas entradas e verifyChain confirma integridade", async () => {
    await appendAudit({ action: "LOGIN", dataType: "auth" });
    await appendAudit({ action: "DATA_ACCESS", dataType: "lista_pacientes" });
    await appendAudit({ action: "DELETION", dataType: "paciente" });

    const result = await verifyChain();
    expect(result.ok).toBe(true);
    expect(result.total).toBe(3);
  });

  it("cada entrada referencia o hashAtual da anterior (encadeamento real)", async () => {
    const hash1 = await appendAudit({ action: "LOGIN", dataType: "auth" });
    const hash2 = await appendAudit({ action: "DATA_ACCESS", dataType: "lista_pacientes" });

    const logs = await prisma.auditLog.findMany({ orderBy: { timestampUtc: "asc" } });
    expect(logs[0].hashAtual).toBe(hash1);
    expect(logs[1].hashAnterior).toBe(hash1);
    expect(logs[1].hashAtual).toBe(hash2);
  });

  it("o primeiro elo referencia GENESIS", async () => {
    await appendAudit({ action: "LOGIN", dataType: "auth" });
    const first = await prisma.auditLog.findFirst({ orderBy: { timestampUtc: "asc" } });
    expect(first?.hashAnterior).toBe("GENESIS");
  });

  it("detecta quebra da cadeia quando uma entrada é corrompida direto no banco", async () => {
    await appendAudit({ action: "LOGIN", dataType: "auth" });
    await appendAudit({ action: "DATA_ACCESS", dataType: "lista_pacientes" });
    await appendAudit({ action: "DELETION", dataType: "paciente" });

    const logs = await prisma.auditLog.findMany({ orderBy: { timestampUtc: "asc" } });
    const middle = logs[1];

    // adulteração direta no banco: muda o resultado sem recalcular o hash da cadeia
    await prisma.auditLog.update({ where: { id: middle.id }, data: { result: "FAILURE" } });
    // também quebra o encadeamento explicitamente para simular remoção/alteração do hashAnterior
    await prisma.auditLog.updateMany({
      where: { id: logs[2].id },
      data: { hashAnterior: "hash-forjado-adulterado" },
    });

    const result = await verifyChain();
    expect(result.ok).toBe(false);
    expect(result.brokenAt).toBe(logs[2].id);
  });
});
