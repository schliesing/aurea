// Teste de isolamento entre profissionais (valida o fix de IDOR): o profissional A cria um
// paciente + sessão; o profissional B (outro "prof", não-admin) NÃO pode ver, listar, nem
// apagar nada do paciente/sessão de A — deve receber 404 (não 403, pra não confirmar que o
// recurso existe). A continua acessando normalmente. admin vê e apaga tudo (não é restrito).

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import type { PrismaClient } from "@prisma/client";
import { createTestProf, resetDb, type TestProf } from "./helpers/fixtures";

function sessionPayload(pacienteNome: string) {
  return {
    paciente: { nome: pacienteNome, sexo: "outro", etnia: "nao_informado" },
    status: "analisada",
    fotos: [],
  };
}

describe("isolamento entre profissionais (IDOR)", () => {
  let app: Express;
  let prisma: PrismaClient;
  let signToken: (u: { id: string; nome: string; role: "admin" | "prof" | "view"; tv: number }) => string;
  let hashPassword: (s: string) => Promise<string>;

  let profA: TestProf;
  let profB: TestProf;
  let admin: TestProf;
  let pacienteId: string;
  let sessaoId: string;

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
    profA = await createTestProf(prisma, signToken, hashPassword, "prof", { nome: "Profissional A" });
    profB = await createTestProf(prisma, signToken, hashPassword, "prof", { nome: "Profissional B" });
    admin = await createTestProf(prisma, signToken, hashPassword, "admin");

    // A cria um paciente + sessão via POST /sessions autenticado como A
    const created = await request(app)
      .post("/api/sessions")
      .set("Authorization", `Bearer ${profA.token}`)
      .send(sessionPayload("Paciente de A"));
    expect(created.status).toBe(201);
    pacienteId = created.body.pacienteId;
    sessaoId = created.body.sessaoId;
  });

  afterAll(async () => {
    await resetDb(prisma);
    await prisma.$disconnect();
  });

  it("a sessão criada grava profissionalId = A (paciente e sessão)", async () => {
    const paciente = await prisma.paciente.findUnique({ where: { id: pacienteId } });
    const sessao = await prisma.sessao.findUnique({ where: { id: sessaoId } });
    expect(paciente?.profissionalId).toBe(profA.id);
    expect(sessao?.profissionalId).toBe(profA.id);
  });

  it("numeração POR TENANT: A e B têm, cada um, a própria ficha #1 (não vaza o contador global)", async () => {
    // A já criou 1 paciente no beforeEach → primeira ficha DELE = #1
    const pacA = await prisma.paciente.findUnique({ where: { id: pacienteId } });
    expect(pacA?.numero).toBe(1);
    // B cria o SEU primeiro paciente → também #1 (sequência própria, não #2)
    const created = await request(app)
      .post("/api/sessions")
      .set("Authorization", `Bearer ${profB.token}`)
      .send(sessionPayload("Paciente de B"));
    expect(created.status).toBe(201);
    const pacB = await prisma.paciente.findUnique({ where: { id: created.body.pacienteId } });
    expect(pacB?.numero).toBe(1);
  });

  describe("B não vê nem acessa os dados de A", () => {
    it("paciente de A não aparece em GET /pacientes de B", async () => {
      const res = await request(app).get("/api/pacientes").set("Authorization", `Bearer ${profB.token}`);
      expect(res.status).toBe(200);
      const ids = (res.body as Array<{ id: string }>).map((p) => p.id);
      expect(ids).not.toContain(pacienteId);
    });

    it("GET /pacientes/:id/sessoes → 404 pra B", async () => {
      const res = await request(app)
        .get(`/api/pacientes/${pacienteId}/sessoes`)
        .set("Authorization", `Bearer ${profB.token}`);
      expect(res.status).toBe(404);
    });

    it("GET /pacientes/:id/toxina-90d → 404 pra B", async () => {
      const res = await request(app)
        .get(`/api/pacientes/${pacienteId}/toxina-90d`)
        .set("Authorization", `Bearer ${profB.token}`);
      expect(res.status).toBe(404);
    });

    it("GET /sessions/:id → 404 pra B", async () => {
      const res = await request(app).get(`/api/sessions/${sessaoId}`).set("Authorization", `Bearer ${profB.token}`);
      expect(res.status).toBe(404);
    });

    it("DELETE /sessions/:id → 404 pra B (não apaga)", async () => {
      const res = await request(app).delete(`/api/sessions/${sessaoId}`).set("Authorization", `Bearer ${profB.token}`);
      expect(res.status).toBe(404);

      // confirma que a sessão de A continua intacta
      const sessao = await prisma.sessao.findUnique({ where: { id: sessaoId } });
      expect(sessao).not.toBeNull();
    });

    it("DELETE /pacientes/:id → 404 pra B (não apaga)", async () => {
      const res = await request(app).delete(`/api/pacientes/${pacienteId}`).set("Authorization", `Bearer ${profB.token}`);
      expect(res.status).toBe(404);

      // confirma que o paciente de A continua intacto
      const paciente = await prisma.paciente.findUnique({ where: { id: pacienteId } });
      expect(paciente).not.toBeNull();
    });

    it("POST /sessions com o pacienteId de A → 404 pra B (não sobrescreve a ficha de A)", async () => {
      // IDOR de ESCRITA: B tenta anexar sessão + reescrever nome/sexo do paciente de A.
      const res = await request(app)
        .post("/api/sessions")
        .set("Authorization", `Bearer ${profB.token}`)
        .send({
          paciente: { id: pacienteId, nome: "Invasor tentou renomear", sexo: "m", etnia: "nao_informado" },
          status: "analisada",
          fotos: [],
        });
      expect(res.status).toBe(404);

      // a ficha de A não foi tocada: nenhuma sessão nova, o dono continua sendo A
      const paciente = await prisma.paciente.findUnique({
        where: { id: pacienteId },
        include: { _count: { select: { sessoes: true } } },
      });
      expect(paciente?.profissionalId).toBe(profA.id);
      expect(paciente?._count.sessoes).toBe(1); // só a sessão original de A
    });

    it("POST /consent com o pacienteId de A → 404 pra B (não forja consentimento cross-tenant)", async () => {
      const res = await request(app)
        .post("/api/consent")
        .set("Authorization", `Bearer ${profB.token}`)
        .send({ version: "v1", biometrico: true, naoDiagnostico: true, pacienteId });
      expect(res.status).toBe(404);
      // nenhum Consent foi gravado amarrado ao paciente de A
      const n = await prisma.consent.count({ where: { pacienteId } });
      expect(n).toBe(0);
    });

    it("POST /consent com pacienteId INEXISTENTE → 404 (não aceita id fabricado)", async () => {
      const res = await request(app)
        .post("/api/consent")
        .set("Authorization", `Bearer ${profB.token}`)
        .send({ version: "v1", biometrico: true, naoDiagnostico: true, pacienteId: "id-fabricado-inexistente" });
      expect(res.status).toBe(404);
    });
  });

  describe("A continua acessando normalmente os próprios dados", () => {
    it("paciente de A aparece em GET /pacientes de A", async () => {
      const res = await request(app).get("/api/pacientes").set("Authorization", `Bearer ${profA.token}`);
      expect(res.status).toBe(200);
      const ids = (res.body as Array<{ id: string }>).map((p) => p.id);
      expect(ids).toContain(pacienteId);
    });

    it("GET /pacientes/:id/sessoes → 200 pra A", async () => {
      const res = await request(app)
        .get(`/api/pacientes/${pacienteId}/sessoes`)
        .set("Authorization", `Bearer ${profA.token}`);
      expect(res.status).toBe(200);
    });

    it("GET /sessions/:id → 200 pra A", async () => {
      const res = await request(app).get(`/api/sessions/${sessaoId}`).set("Authorization", `Bearer ${profA.token}`);
      expect(res.status).toBe(200);
      expect(res.body.id).toBe(sessaoId);
    });

    it("POST /consent do PRÓPRIO paciente → 201 pra A", async () => {
      const res = await request(app)
        .post("/api/consent")
        .set("Authorization", `Bearer ${profA.token}`)
        .send({ version: "v1", biometrico: true, naoDiagnostico: true, pacienteId });
      expect(res.status).toBe(201);
    });
  });

  describe("admin vê e apaga o paciente de A normalmente (não é restrito)", () => {
    it("paciente de A aparece em GET /pacientes de admin", async () => {
      const res = await request(app).get("/api/pacientes").set("Authorization", `Bearer ${admin.token}`);
      expect(res.status).toBe(200);
      const ids = (res.body as Array<{ id: string }>).map((p) => p.id);
      expect(ids).toContain(pacienteId);
    });

    it("GET /sessions/:id → 200 pra admin", async () => {
      const res = await request(app).get(`/api/sessions/${sessaoId}`).set("Authorization", `Bearer ${admin.token}`);
      expect(res.status).toBe(200);
    });

    it("DELETE /pacientes/:id → 200 pra admin (apaga de fato)", async () => {
      const res = await request(app).delete(`/api/pacientes/${pacienteId}`).set("Authorization", `Bearer ${admin.token}`);
      expect(res.status).toBe(200);

      const paciente = await prisma.paciente.findUnique({ where: { id: pacienteId } });
      expect(paciente).toBeNull();
    });
  });
});
