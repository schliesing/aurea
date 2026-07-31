// Testes de autenticação: login (senha certa/errada, conta inativa) e requireAuth (sem
// token, token inválido, token de conta com tokenVersion desatualizado = revogação).
// Bate direto nas rotas HTTP via supertest, contra o app real (routers de verdade).

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import type { PrismaClient } from "@prisma/client";
import { createTestProf, resetDb } from "./helpers/fixtures";

describe("auth", () => {
  let app: Express;
  let prisma: PrismaClient;
  let signToken: (u: { id: string; nome: string; role: "admin" | "prof" | "view"; tv: number }) => string;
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

  describe("POST /api/auth/login", () => {
    it("autentica com e-mail e senha corretos e devolve um token", async () => {
      const prof = await createTestProf(prisma, signToken, hashPassword, "prof");

      const res = await request(app).post("/api/auth/login").send({ email: prof.email, senha: prof.senha });

      expect(res.status).toBe(200);
      expect(typeof res.body.token).toBe("string");
      expect(res.body.user.id).toBe(prof.id);
      expect(res.body.user.role).toBe("prof");
    });

    it("rejeita senha errada com 401", async () => {
      const prof = await createTestProf(prisma, signToken, hashPassword, "prof");

      const res = await request(app).post("/api/auth/login").send({ email: prof.email, senha: "senha-errada" });

      expect(res.status).toBe(401);
      expect(res.body.token).toBeUndefined();
    });

    it("rejeita e-mail inexistente com 401 (sem vazar se a conta existe)", async () => {
      const res = await request(app).post("/api/auth/login").send({ email: "ninguem@example.com", senha: "qualquer" });
      expect(res.status).toBe(401);
    });

    it("rejeita login de conta desativada com 403, mesmo com senha correta", async () => {
      const prof = await createTestProf(prisma, signToken, hashPassword, "prof", { ativo: false });

      const res = await request(app).post("/api/auth/login").send({ email: prof.email, senha: prof.senha });

      expect(res.status).toBe(403);
      expect(res.body.token).toBeUndefined();
    });
  });

  describe("requireAuth (barreira global)", () => {
    it("rejeita requisição sem token com 401", async () => {
      const res = await request(app).get("/api/pacientes");
      expect(res.status).toBe(401);
    });

    it("rejeita token malformado/inválido com 401", async () => {
      const res = await request(app).get("/api/pacientes").set("Authorization", "Bearer token-invalido-qualquer");
      expect(res.status).toBe(401);
    });

    it("aceita um token válido de conta ativa", async () => {
      const prof = await createTestProf(prisma, signToken, hashPassword, "prof");
      const res = await request(app).get("/api/pacientes").set("Authorization", `Bearer ${prof.token}`);
      expect(res.status).toBe(200);
    });

    it("rejeita token cuja tokenVersion não bate mais com o banco (revogação/rotação)", async () => {
      const prof = await createTestProf(prisma, signToken, hashPassword, "prof", { tokenVersion: 0 });
      // simula rotação de sessão: admin bumpou o tokenVersion (ex.: reset de senha/logout global)
      await prisma.profissional.update({ where: { id: prof.id }, data: { tokenVersion: 1 } });

      const res = await request(app).get("/api/pacientes").set("Authorization", `Bearer ${prof.token}`);

      expect(res.status).toBe(401);
    });

    it("rejeita token de conta desativada depois de emitido (ex.: admin desativou no meio da sessão)", async () => {
      const prof = await createTestProf(prisma, signToken, hashPassword, "prof");
      await prisma.profissional.update({ where: { id: prof.id }, data: { ativo: false } });

      const res = await request(app).get("/api/pacientes").set("Authorization", `Bearer ${prof.token}`);

      expect(res.status).toBe(401);
    });
  });
});
