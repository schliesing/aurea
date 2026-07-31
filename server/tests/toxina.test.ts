// Teste da janela móvel de toxina de 90 dias (GET /pacientes/:id/toxina-90d). O endpoint soma
// o snapshot `doseBtxU` das sessões dos ÚLTIMOS 90 dias — a agregação SQL não tinha teste
// (achado da auditoria). Cobrimos: (1) a janela realmente exclui sessão >90d; (2) isolamento
// por dono (404 pra outro profissional, não vaza dose de paciente alheio).

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import type { PrismaClient } from "@prisma/client";
import { createTestProf, resetDb } from "./helpers/fixtures";

type TestRole = "admin" | "prof" | "view";

function sessionPayload(nome: string, doseBtxU: number, pacienteId?: string) {
  return {
    paciente: { ...(pacienteId ? { id: pacienteId } : {}), nome, sexo: "outro", etnia: "nao_informado" },
    status: "analisada",
    doseBtxU,
    fotos: [],
  };
}

describe("toxina 90 dias (janela móvel)", () => {
  let app: Express;
  let prisma: PrismaClient;
  let signToken: (u: { id: string; nome: string; role: TestRole; tv: number }) => string;
  let hashPassword: (s: string) => Promise<string>;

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
  });

  afterAll(async () => {
    await resetDb(prisma);
    await prisma.$disconnect();
  });

  it("soma só as sessões dos últimos 90 dias e EXCLUI a mais antiga", async () => {
    const prof = await createTestProf(prisma, signToken, hashPassword, "prof");
    const auth = `Bearer ${prof.token}`;

    // sessão 1 (recente, 20 U) — cria o paciente
    const r1 = await request(app).post("/api/sessions").set("Authorization", auth).send(sessionPayload("Paciente Toxina", 20));
    expect(r1.status).toBe(201);
    const pacienteId = r1.body.pacienteId as string;

    // sessão 2 (recente, 15 U) — mesmo paciente
    const r2 = await request(app).post("/api/sessions").set("Authorization", auth).send(sessionPayload("Paciente Toxina", 15, pacienteId));
    expect(r2.status).toBe(201);

    // sessão 3 (30 U) — mesmo paciente, mas BACKDATED para 120 dias atrás (fora da janela)
    const r3 = await request(app).post("/api/sessions").set("Authorization", auth).send(sessionPayload("Paciente Toxina", 30, pacienteId));
    expect(r3.status).toBe(201);
    const cemVinteDias = new Date(Date.now() - 120 * 24 * 60 * 60 * 1000);
    await prisma.sessao.update({ where: { id: r3.body.sessaoId as string }, data: { criadoEm: cemVinteDias } });

    // janela de 90 dias = 20 + 15 = 35 (os 30 U da sessão de 120 dias NÃO entram)
    const res = await request(app).get(`/api/pacientes/${pacienteId}/toxina-90d`).set("Authorization", auth);
    expect(res.status).toBe(200);
    expect(res.body.btxU).toBe(35);
  });

  it("devolve 0 quando não há sessões com dose", async () => {
    const prof = await createTestProf(prisma, signToken, hashPassword, "prof");
    const auth = `Bearer ${prof.token}`;
    const r = await request(app).post("/api/sessions").set("Authorization", auth).send(sessionPayload("Sem Dose", 0));
    const res = await request(app).get(`/api/pacientes/${r.body.pacienteId}/toxina-90d`).set("Authorization", auth);
    expect(res.status).toBe(200);
    expect(res.body.btxU).toBe(0);
  });

  it("404 para paciente de OUTRO profissional (não vaza a dose acumulada)", async () => {
    const a = await createTestProf(prisma, signToken, hashPassword, "prof");
    const b = await createTestProf(prisma, signToken, hashPassword, "prof", { email: "outro.prof@example.com" });
    const r = await request(app).post("/api/sessions").set("Authorization", `Bearer ${a.token}`).send(sessionPayload("Paciente de A", 10));
    const res = await request(app).get(`/api/pacientes/${r.body.pacienteId}/toxina-90d`).set("Authorization", `Bearer ${b.token}`);
    expect(res.status).toBe(404);
  });
});
