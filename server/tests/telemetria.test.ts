// Telemetria de uso/resultado (Fase 4). POST grava eventos agregáveis (autenticado, sem PII);
// tipos inválidos são rejeitados; o resumo é admin-only.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import type { PrismaClient } from "@prisma/client";
import { createTestProf, resetDb, type TestProf } from "./helpers/fixtures";

describe("telemetria (Fase 4)", () => {
  let app: Express;
  let prisma: PrismaClient;
  let signToken: (u: { id: string; nome: string; role: "admin" | "prof" | "view"; tv: number }) => string;
  let hashPassword: (s: string) => Promise<string>;
  let prof: TestProf;
  let admin: TestProf;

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
    prof = await createTestProf(prisma, signToken, hashPassword, "prof");
    admin = await createTestProf(prisma, signToken, hashPassword, "admin");
  });

  afterAll(async () => {
    await resetDb(prisma);
    await prisma.$disconnect();
  });

  it("grava um evento válido (202) associado ao profissional", async () => {
    const r = await request(app)
      .post("/api/telemetria")
      .set("Authorization", `Bearer ${prof.token}`)
      .send({ tipo: "laudo_emitido", dados: { duracaoMs: 42000, nCapturas: 2 } });
    expect(r.status).toBe(202);

    const ev = await prisma.telemetriaEvento.findFirst({ where: { tipo: "laudo_emitido" } });
    expect(ev).not.toBeNull();
    expect(ev!.profissionalId).toBe(prof.id);
    expect(JSON.parse(ev!.dados!)).toMatchObject({ duracaoMs: 42000, nCapturas: 2 });
  });

  it("rejeita tipo desconhecido com 400", async () => {
    const r = await request(app)
      .post("/api/telemetria")
      .set("Authorization", `Bearer ${prof.token}`)
      .send({ tipo: "roubar_dados", dados: {} });
    expect(r.status).toBe(400);
  });

  it("exige autenticação (401 sem token)", async () => {
    const r = await request(app).post("/api/telemetria").send({ tipo: "sessao_iniciada" });
    expect(r.status).toBe(401);
  });

  it("o resumo é admin-only: prof recebe 403, admin recebe os agregados", async () => {
    // semeia alguns eventos
    for (const [tipo, dados] of [
      ["sessao_iniciada", {}],
      ["sessao_iniciada", {}],
      ["laudo_emitido", { duracaoMs: 30000 }],
    ] as const) {
      await request(app).post("/api/telemetria").set("Authorization", `Bearer ${prof.token}`).send({ tipo, dados });
    }

    const comoProf = await request(app).get("/api/admin/telemetria").set("Authorization", `Bearer ${prof.token}`);
    expect(comoProf.status).toBe(403);

    const comoAdmin = await request(app).get("/api/admin/telemetria").set("Authorization", `Bearer ${admin.token}`);
    expect(comoAdmin.status).toBe(200);
    expect(comoAdmin.body.porTipo.sessao_iniciada).toBe(2);
    expect(comoAdmin.body.porTipo.laudo_emitido).toBe(1);
    expect(comoAdmin.body.tempoMedioConsultaMs).toBe(30000);
    expect(comoAdmin.body.taxaConclusao).toBeCloseTo(0.5, 5); // 1 laudo / 2 sessões
  });

  it("limita a 12 campos em dados (barreira anti-PII acidental)", async () => {
    const dados: Record<string, number> = {};
    for (let i = 0; i < 13; i++) dados[`c${i}`] = i;
    const r = await request(app)
      .post("/api/telemetria")
      .set("Authorization", `Bearer ${prof.token}`)
      .send({ tipo: "sessao_iniciada", dados });
    expect(r.status).toBe(400);
  });
});
