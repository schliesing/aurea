// Consentimento separado por finalidade + comprovante + revogação (Fase 1 da auditoria, LGPD).
// Bate nas rotas HTTP reais. Isolamento por tenant (um prof não vê o consentimento do paciente
// de outro).

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import type { PrismaClient } from "@prisma/client";
import { createTestProf, resetDb, type TestProf } from "./helpers/fixtures";

const VERSION = "consent-v2-2026-07";

describe("consentimento separado por finalidade (LGPD)", () => {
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

  it("grava as finalidades separadas; as opcionais omitidas ficam false (nada pré-aceito)", async () => {
    const post = await request(app)
      .post("/api/consent")
      .set("Authorization", `Bearer ${profA.token}`)
      .send({ version: VERSION, biometrico: true, naoDiagnostico: true, armazenamentoFoto: true, pacienteId });
    expect(post.status).toBe(201);

    const comp = await request(app).get(`/api/consent/${pacienteId}`).set("Authorization", `Bearer ${profA.token}`);
    expect(comp.status).toBe(200);
    expect(comp.body.consentido).toBe(true);
    expect(comp.body.consent.finalidades).toMatchObject({
      biometrico: true,
      naoDiagnostico: true,
      armazenamentoFoto: true,
      comparacaoLongitudinal: false, // omitido → false
      laudo: false,
      melhoriaModelo: false, // NUNCA pré-aceito
    });
  });

  it("rejeita consentimento sem a base obrigatória (biometrico/naoDiagnostico) com 422", async () => {
    const res = await request(app)
      .post("/api/consent")
      .set("Authorization", `Bearer ${profA.token}`)
      .send({ version: VERSION, biometrico: true, naoDiagnostico: false, pacienteId });
    expect(res.status).toBe(422);
  });

  it("o comprovante de um paciente é isolado: outro profissional recebe 404", async () => {
    await request(app)
      .post("/api/consent")
      .set("Authorization", `Bearer ${profA.token}`)
      .send({ version: VERSION, biometrico: true, naoDiagnostico: true, pacienteId });

    const comoB = await request(app).get(`/api/consent/${pacienteId}`).set("Authorization", `Bearer ${profB.token}`);
    expect(comoB.status).toBe(404);
  });

  it("revogar marca o consentimento vigente como revogado (comprovante seguinte fica sem consentimento)", async () => {
    await request(app)
      .post("/api/consent")
      .set("Authorization", `Bearer ${profA.token}`)
      .send({ version: VERSION, biometrico: true, naoDiagnostico: true, laudo: true, pacienteId });

    const rev = await request(app)
      .post(`/api/consent/${pacienteId}/revogar`)
      .set("Authorization", `Bearer ${profA.token}`);
    expect(rev.status).toBe(200);
    expect(rev.body.revogados).toBeGreaterThanOrEqual(1);

    const comp = await request(app).get(`/api/consent/${pacienteId}`).set("Authorization", `Bearer ${profA.token}`);
    expect(comp.body.consentido).toBe(false);
  });

  it("um profissional não revoga o consentimento do paciente de outro (404)", async () => {
    const comoB = await request(app)
      .post(`/api/consent/${pacienteId}/revogar`)
      .set("Authorization", `Bearer ${profB.token}`);
    expect(comoB.status).toBe(404);
  });
});
