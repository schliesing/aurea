// Relatório de validação (Fase 4): agrega as métricas das sessões salvas por grupo sexo×etnia,
// para revelar cobertura da coorte e possível viés. Admin-only.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import type { PrismaClient } from "@prisma/client";
import { createTestProf, resetDb, type TestProf } from "./helpers/fixtures";

function sessao(nome: string, sexo: string, etnia: string, ratioAlar: number) {
  return {
    paciente: { nome, sexo, etnia },
    status: "analisada",
    metrics: {
      quintos: { ratioAlar, ratioFifth: 1.0 },
      simetria: { globalPct: 2.0 },
      tercos: { ratio2: 1.05 },
    },
    fotos: [],
  };
}

describe("relatório de validação (Fase 4)", () => {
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

  it("agrega as métricas por grupo sexo×etnia (média) e conta n (cobertura)", async () => {
    // grupo f/caucasian: 2 sessões (ratioAlar 1.0 e 1.2 → média 1.1); grupo m/latino: 1
    for (const s of [
      sessao("A", "f", "caucasian", 1.0),
      sessao("B", "f", "caucasian", 1.2),
      sessao("C", "m", "latino", 0.9),
    ]) {
      const r = await request(app).post("/api/sessions").set("Authorization", `Bearer ${prof.token}`).send(s);
      expect(r.status).toBe(201);
    }

    const res = await request(app).get("/api/admin/validacao").set("Authorization", `Bearer ${admin.token}`);
    expect(res.status).toBe(200);
    expect(res.body.totalSessoes).toBe(3);

    const fc = res.body.grupos.find((g: { grupo: string }) => g.grupo === "f/caucasian");
    expect(fc.n).toBe(2);
    expect(fc.metricas.ratioAlar.media).toBeCloseTo(1.1, 5);

    const ml = res.body.grupos.find((g: { grupo: string }) => g.grupo === "m/latino");
    expect(ml.n).toBe(1);
    expect(ml.metricas.ratioAlar.media).toBeCloseTo(0.9, 5);
  });

  it("é admin-only: profissional comum recebe 403", async () => {
    const r = await request(app).get("/api/admin/validacao").set("Authorization", `Bearer ${prof.token}`);
    expect(r.status).toBe(403);
  });
});
