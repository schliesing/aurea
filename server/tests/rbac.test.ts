// Testes de RBAC: profissional role "view" (só leitura) deve receber 403 nas rotas de
// escrita (POST /sessions, DELETE /sessions/:id, DELETE /pacientes/:id, POST /consent).
// "prof" e "admin" devem conseguir. Todos os papéis conseguem GET.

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

describe("rbac", () => {
  let app: Express;
  let prisma: PrismaClient;
  let signToken: (u: { id: string; nome: string; role: "admin" | "prof" | "view"; tv: number }) => string;
  let hashPassword: (s: string) => Promise<string>;

  let admin: TestProf;
  let prof: TestProf;
  let view: TestProf;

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
    admin = await createTestProf(prisma, signToken, hashPassword, "admin");
    prof = await createTestProf(prisma, signToken, hashPassword, "prof");
    view = await createTestProf(prisma, signToken, hashPassword, "view");
  });

  afterAll(async () => {
    await resetDb(prisma);
    await prisma.$disconnect();
  });

  describe("POST /api/sessions", () => {
    it("view recebe 403", async () => {
      const res = await request(app)
        .post("/api/sessions")
        .set("Authorization", `Bearer ${view.token}`)
        .send(sessionPayload("Paciente View"));
      expect(res.status).toBe(403);
    });

    it("prof consegue (201)", async () => {
      const res = await request(app)
        .post("/api/sessions")
        .set("Authorization", `Bearer ${prof.token}`)
        .send(sessionPayload("Paciente Prof"));
      expect(res.status).toBe(201);
    });

    it("admin consegue (201)", async () => {
      const res = await request(app)
        .post("/api/sessions")
        .set("Authorization", `Bearer ${admin.token}`)
        .send(sessionPayload("Paciente Admin"));
      expect(res.status).toBe(201);
    });
  });

  describe("DELETE /api/sessions/:id", () => {
    it("view recebe 403", async () => {
      const created = await request(app)
        .post("/api/sessions")
        .set("Authorization", `Bearer ${prof.token}`)
        .send(sessionPayload("Paciente p/ deletar sessão"));
      const sessaoId = created.body.sessaoId;

      const res = await request(app).delete(`/api/sessions/${sessaoId}`).set("Authorization", `Bearer ${view.token}`);
      expect(res.status).toBe(403);
    });

    it("prof consegue apagar a própria sessão (200)", async () => {
      const created = await request(app)
        .post("/api/sessions")
        .set("Authorization", `Bearer ${prof.token}`)
        .send(sessionPayload("Paciente p/ deletar sessão prof"));
      const sessaoId = created.body.sessaoId;

      const res = await request(app).delete(`/api/sessions/${sessaoId}`).set("Authorization", `Bearer ${prof.token}`);
      expect(res.status).toBe(200);
    });

    it("admin consegue apagar (200)", async () => {
      const created = await request(app)
        .post("/api/sessions")
        .set("Authorization", `Bearer ${admin.token}`)
        .send(sessionPayload("Paciente p/ deletar sessão admin"));
      const sessaoId = created.body.sessaoId;

      const res = await request(app).delete(`/api/sessions/${sessaoId}`).set("Authorization", `Bearer ${admin.token}`);
      expect(res.status).toBe(200);
    });
  });

  describe("DELETE /api/pacientes/:id", () => {
    it("view recebe 403", async () => {
      const created = await request(app)
        .post("/api/sessions")
        .set("Authorization", `Bearer ${prof.token}`)
        .send(sessionPayload("Paciente p/ deletar ficha"));
      const pacienteId = created.body.pacienteId;

      const res = await request(app).delete(`/api/pacientes/${pacienteId}`).set("Authorization", `Bearer ${view.token}`);
      expect(res.status).toBe(403);
    });

    it("prof consegue apagar a própria ficha (200)", async () => {
      const created = await request(app)
        .post("/api/sessions")
        .set("Authorization", `Bearer ${prof.token}`)
        .send(sessionPayload("Paciente p/ deletar ficha prof"));
      const pacienteId = created.body.pacienteId;

      const res = await request(app).delete(`/api/pacientes/${pacienteId}`).set("Authorization", `Bearer ${prof.token}`);
      expect(res.status).toBe(200);
    });

    it("admin consegue apagar (200)", async () => {
      const created = await request(app)
        .post("/api/sessions")
        .set("Authorization", `Bearer ${admin.token}`)
        .send(sessionPayload("Paciente p/ deletar ficha admin"));
      const pacienteId = created.body.pacienteId;

      const res = await request(app).delete(`/api/pacientes/${pacienteId}`).set("Authorization", `Bearer ${admin.token}`);
      expect(res.status).toBe(200);
    });
  });

  describe("POST /api/consent", () => {
    const consentPayload = { version: "v1", biometrico: true, naoDiagnostico: true };

    it("view recebe 403", async () => {
      const res = await request(app).post("/api/consent").set("Authorization", `Bearer ${view.token}`).send(consentPayload);
      expect(res.status).toBe(403);
    });

    it("prof consegue (201)", async () => {
      const res = await request(app).post("/api/consent").set("Authorization", `Bearer ${prof.token}`).send(consentPayload);
      expect(res.status).toBe(201);
    });

    it("admin consegue (201)", async () => {
      const res = await request(app).post("/api/consent").set("Authorization", `Bearer ${admin.token}`).send(consentPayload);
      expect(res.status).toBe(201);
    });
  });

  describe("GET (leitura) — todos os papéis conseguem", () => {
    it("view consegue GET /api/pacientes", async () => {
      const res = await request(app).get("/api/pacientes").set("Authorization", `Bearer ${view.token}`);
      expect(res.status).toBe(200);
    });

    it("prof consegue GET /api/pacientes", async () => {
      const res = await request(app).get("/api/pacientes").set("Authorization", `Bearer ${prof.token}`);
      expect(res.status).toBe(200);
    });

    it("admin consegue GET /api/pacientes", async () => {
      const res = await request(app).get("/api/pacientes").set("Authorization", `Bearer ${admin.token}`);
      expect(res.status).toBe(200);
    });
  });
});
