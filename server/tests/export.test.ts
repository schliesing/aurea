// Portabilidade (export LGPD art. 18) + amarração do consentimento ao paciente no save.
// Bate nas rotas HTTP reais. Isolamento por tenant e guarda anti-sequestro de consent.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import type { PrismaClient } from "@prisma/client";
import { createTestProf, resetDb, type TestProf } from "./helpers/fixtures";

const VERSION = "consent-v2-2026-07";

describe("portabilidade (export) + amarração de consentimento ao paciente (LGPD)", () => {
  let app: Express;
  let prisma: PrismaClient;
  let signToken: (u: { id: string; nome: string; role: "admin" | "prof" | "view"; tv: number }) => string;
  let hashPassword: (s: string) => Promise<string>;
  let profA: TestProf;
  let profB: TestProf;
  let pacienteId: string;

  beforeAll(async () => {
    const { buildTestApp } = await import("./helpers/app");
    const dbMod = await import("../src/db");
    const authMod = await import("../src/auth");
    app = await buildTestApp();
    prisma = dbMod.prisma;
    signToken = authMod.signToken;
    hashPassword = authMod.hashPassword;
  });

  beforeEach(async () => {
    await resetDb(prisma);
    profA = await createTestProf(prisma, signToken, hashPassword, "prof", { nome: "Prof A" });
    profB = await createTestProf(prisma, signToken, hashPassword, "prof", { nome: "Prof B" });
    const created = await request(app)
      .post("/api/sessions")
      .set("Authorization", `Bearer ${profA.token}`)
      .send({ paciente: { nome: "Paciente de A", sexo: "f", etnia: "caucasian" }, status: "analisada", fotos: [] });
    expect(created.status).toBe(201);
    pacienteId = created.body.pacienteId;
  });

  afterAll(async () => {
    await resetDb(prisma);
    await prisma.$disconnect();
  });

  it("export devolve ficha + consentimentos + sessões do paciente", async () => {
    await request(app)
      .post("/api/consent")
      .set("Authorization", `Bearer ${profA.token}`)
      .send({ version: VERSION, biometrico: true, naoDiagnostico: true, laudo: true, pacienteId });

    const exp = await request(app).get(`/api/pacientes/${pacienteId}/export`).set("Authorization", `Bearer ${profA.token}`);
    expect(exp.status).toBe(200);
    expect(exp.body.paciente.id).toBe(pacienteId);
    expect(exp.body.paciente.nome).toBe("Paciente de A");
    expect(Array.isArray(exp.body.consentimentos)).toBe(true);
    expect(exp.body.consentimentos.length).toBeGreaterThanOrEqual(1);
    expect(exp.body.consentimentos[0].finalidades.laudo).toBe(true);
    expect(Array.isArray(exp.body.sessoes)).toBe(true);
    expect(exp.body.sessoes.length).toBeGreaterThanOrEqual(1);
    expect(typeof exp.body.geradoEm).toBe("string");
  });

  it("export é isolado por tenant: outro profissional recebe 404", async () => {
    const comoB = await request(app).get(`/api/pacientes/${pacienteId}/export`).set("Authorization", `Bearer ${profB.token}`);
    expect(comoB.status).toBe(404);
  });

  it("registra o export como action EXPORT com finalidade portabilidade na trilha de auditoria", async () => {
    await request(app).get(`/api/pacientes/${pacienteId}/export`).set("Authorization", `Bearer ${profA.token}`);
    // AuditLog guarda pacienteIdHash (hasheado), não o id em claro — filtra pelo dataType.
    const log = await prisma.auditLog.findFirst({ where: { dataType: "export_paciente" } });
    expect(log).not.toBeNull();
    expect(log?.action).toBe("EXPORT");
    expect(log?.purpose).toBe("portabilidade");
  });

  it("save com consentId amarra o consentimento órfão ao paciente (comprovante passa a existir)", async () => {
    // consentimento dado ANTES do paciente ter id → nasce órfão (pacienteId null)
    const c = await request(app)
      .post("/api/consent")
      .set("Authorization", `Bearer ${profA.token}`)
      .send({ version: VERSION, biometrico: true, naoDiagnostico: true });
    expect(c.status).toBe(201);
    const consentId = c.body.consentId as string;

    // ainda órfão → o comprovante do paciente não encontra consentimento vigente
    const antes = await request(app).get(`/api/consent/${pacienteId}`).set("Authorization", `Bearer ${profA.token}`);
    expect(antes.body.consentido).toBe(false);

    // salva reusando o paciente e passando o consentId → backend amarra o consent ao pacienteId
    const save = await request(app)
      .post("/api/sessions")
      .set("Authorization", `Bearer ${profA.token}`)
      .send({ paciente: { id: pacienteId, nome: "Paciente de A", sexo: "f", etnia: "caucasian" }, consentId, fotos: [] });
    expect(save.status).toBe(201);

    const depois = await request(app).get(`/api/consent/${pacienteId}`).set("Authorization", `Bearer ${profA.token}`);
    expect(depois.body.consentido).toBe(true);
  });

  it("não sequestra consent de outro profissional: consentId de B não vincula ao paciente de A", async () => {
    // B cria um consent órfão dele
    const cB = await request(app)
      .post("/api/consent")
      .set("Authorization", `Bearer ${profB.token}`)
      .send({ version: VERSION, biometrico: true, naoDiagnostico: true });
    expect(cB.status).toBe(201);

    // A salva o próprio paciente tentando passar o consentId de B → guarda impede o vínculo
    const save = await request(app)
      .post("/api/sessions")
      .set("Authorization", `Bearer ${profA.token}`)
      .send({ paciente: { id: pacienteId, nome: "Paciente de A", sexo: "f", etnia: "caucasian" }, consentId: cB.body.consentId, fotos: [] });
    expect(save.status).toBe(201);

    const comp = await request(app).get(`/api/consent/${pacienteId}`).set("Authorization", `Bearer ${profA.token}`);
    expect(comp.body.consentido).toBe(false); // nada foi vinculado
  });
});
