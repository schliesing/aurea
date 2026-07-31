// Testes de billing (Stripe) SEM tocar na API real do Stripe. O ambiente de teste NÃO define
// STRIPE_SECRET_KEY (ver tests/setup-env.ts) → por padrão o billing está DORMENTE. Cobrimos:
//  (a) /billing/status devolve active:true, hasBilling:false (pré-lançamento não bloqueia);
//  (b) requireActiveSubscription NÃO bloqueia com billing desligado;
//  (c) signup cria prof "prof", rejeita e-mail duplicado (409) e senha curta (400), nunca
//      aceita role custom;
//  (d) checkout/portal/webhook devolvem 503 sem billing configurado;
//  + com billing LIGADO (só setando STRIPE_SECRET_KEY — a trava NÃO chama a API do Stripe):
//    prof sem assinatura → 402; admin passa; prof "active" passa.
//
// Nenhum caso aqui aciona a API do Stripe: a trava lê só o banco, e checkout/portal/webhook
// caem no 503 antes de instanciar o cliente quando a chave está ausente.

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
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

const consentPayload = { version: "v1", biometrico: true, naoDiagnostico: true };

describe("billing", () => {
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
    // garante billing DORMENTE por padrão em cada teste (alguns testes ligam e restauram)
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_PRICE_ID;
    delete process.env.STRIPE_WEBHOOK_SECRET;
    await resetDb(prisma);
  });

  afterEach(() => {
    delete process.env.STRIPE_SECRET_KEY;
    delete process.env.STRIPE_PRICE_ID;
    delete process.env.STRIPE_WEBHOOK_SECRET;
  });

  afterAll(async () => {
    await resetDb(prisma);
    await prisma.$disconnect();
  });

  // ---- (a) status sem billing configurado ----
  describe("GET /api/billing/status (billing dormente)", () => {
    it("devolve hasBilling:false e active:true (pré-lançamento não bloqueia)", async () => {
      const prof = await createTestProf(prisma, signToken, hashPassword, "prof");
      const res = await request(app).get("/api/billing/status").set("Authorization", `Bearer ${prof.token}`);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ hasBilling: false, active: true, status: "none", currentPeriodEnd: null });
    });
  });

  // ---- (b) trava liberada com billing desligado ----
  describe("requireActiveSubscription (billing dormente)", () => {
    it("NÃO bloqueia POST /api/sessions de um prof sem assinatura", async () => {
      const prof = await createTestProf(prisma, signToken, hashPassword, "prof");
      const res = await request(app)
        .post("/api/sessions")
        .set("Authorization", `Bearer ${prof.token}`)
        .send(sessionPayload("Paciente Sem Billing"));
      expect(res.status).toBe(201);
    });

    it("NÃO bloqueia POST /api/consent de um prof sem assinatura", async () => {
      const prof = await createTestProf(prisma, signToken, hashPassword, "prof");
      const res = await request(app).post("/api/consent").set("Authorization", `Bearer ${prof.token}`).send(consentPayload);
      expect(res.status).toBe(201);
    });
  });

  // ---- (c) cadastro público ----
  describe("POST /api/auth/signup", () => {
    it("cria um profissional role 'prof', ativo, sem assinatura, e devolve token", async () => {
      const res = await request(app)
        .post("/api/auth/signup")
        .send({ nome: "Dra. Nova", email: "nova@example.com", senha: "senha-forte-123", aceiteTermos: true });
      expect(res.status).toBe(201);
      expect(typeof res.body.token).toBe("string");
      expect(res.body.user.role).toBe("prof");

      const criado = await prisma.profissional.findUnique({ where: { email: "nova@example.com" } });
      expect(criado?.role).toBe("prof");
      expect(criado?.ativo).toBe(true);
      expect(criado?.subscriptionStatus).toBe("none");
    });

    it("rejeita e-mail duplicado com 409", async () => {
      await createTestProf(prisma, signToken, hashPassword, "prof", { email: "dup@example.com" });
      const res = await request(app)
        .post("/api/auth/signup")
        .send({ nome: "Outro", email: "dup@example.com", senha: "senha-forte-123", aceiteTermos: true });
      expect(res.status).toBe(409);
    });

    it("rejeita senha curta (<8) com 400", async () => {
      const res = await request(app)
        .post("/api/auth/signup")
        .send({ nome: "Curta", email: "curta@example.com", senha: "1234567", aceiteTermos: true });
      expect(res.status).toBe(400);
    });

    it("rejeita sem aceite dos termos com 400", async () => {
      const res = await request(app)
        .post("/api/auth/signup")
        .send({ nome: "Sem Termos", email: "semtermos@example.com", senha: "senha-forte-123" });
      expect(res.status).toBe(400);
    });

    it("NUNCA aceita role custom — ignora role:'admin' do cliente e cria como 'prof'", async () => {
      const res = await request(app)
        .post("/api/auth/signup")
        .send({ nome: "Espertinho", email: "esperto@example.com", senha: "senha-forte-123", aceiteTermos: true, role: "admin" });
      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe("prof");
      const criado = await prisma.profissional.findUnique({ where: { email: "esperto@example.com" } });
      expect(criado?.role).toBe("prof");
    });
  });

  // ---- (d) checkout/portal/webhook sem billing → 503 ----
  describe("endpoints de billing sem Stripe configurado → 503", () => {
    it("POST /api/billing/checkout → 503", async () => {
      const prof = await createTestProf(prisma, signToken, hashPassword, "prof");
      const res = await request(app).post("/api/billing/checkout").set("Authorization", `Bearer ${prof.token}`).send({});
      expect(res.status).toBe(503);
      expect(res.body.error).toBe("billing não configurado");
    });

    it("POST /api/billing/portal → 503", async () => {
      const prof = await createTestProf(prisma, signToken, hashPassword, "prof");
      const res = await request(app).post("/api/billing/portal").set("Authorization", `Bearer ${prof.token}`).send({});
      expect(res.status).toBe(503);
      expect(res.body.error).toBe("billing não configurado");
    });

    it("POST /api/stripe/webhook (público) → 503", async () => {
      const res = await request(app)
        .post("/api/stripe/webhook")
        .set("Content-Type", "application/json")
        .send(JSON.stringify({ type: "customer.subscription.updated" }));
      expect(res.status).toBe(503);
      expect(res.body.error).toBe("billing não configurado");
    });
  });

  // ---- trava COM billing ligado (sem chamar a API do Stripe: a trava só lê o banco) ----
  describe("requireActiveSubscription (billing LIGADO)", () => {
    // Basta a chave existir para hasBilling()=true; a trava lê o status do banco, não a API.
    beforeEach(() => {
      process.env.STRIPE_SECRET_KEY = "sk_test_dummy_para_hasBilling";
    });

    it("prof SEM assinatura ativa → 402 needsSubscription", async () => {
      const prof = await createTestProf(prisma, signToken, hashPassword, "prof");
      // status "none" (default do signup) — aqui createTestProf não seta, fica null → também bloqueia
      const res = await request(app)
        .post("/api/sessions")
        .set("Authorization", `Bearer ${prof.token}`)
        .send(sessionPayload("Bloqueado"));
      expect(res.status).toBe(402);
      expect(res.body).toMatchObject({ needsSubscription: true });
    });

    it("admin passa mesmo sem assinatura (não é barrado por billing)", async () => {
      const admin = await createTestProf(prisma, signToken, hashPassword, "admin");
      const res = await request(app)
        .post("/api/sessions")
        .set("Authorization", `Bearer ${admin.token}`)
        .send(sessionPayload("Admin passa"));
      expect(res.status).toBe(201);
    });

    it("prof com assinatura 'active' passa (201)", async () => {
      const prof = await createTestProf(prisma, signToken, hashPassword, "prof");
      await prisma.profissional.update({ where: { id: prof.id }, data: { subscriptionStatus: "active" } });
      const res = await request(app)
        .post("/api/sessions")
        .set("Authorization", `Bearer ${prof.token}`)
        .send(sessionPayload("Assinante ativo"));
      expect(res.status).toBe(201);
    });

    it("prof com assinatura 'trialing' passa (201)", async () => {
      const prof = await createTestProf(prisma, signToken, hashPassword, "prof");
      await prisma.profissional.update({ where: { id: prof.id }, data: { subscriptionStatus: "trialing" } });
      const res = await request(app)
        .post("/api/sessions")
        .set("Authorization", `Bearer ${prof.token}`)
        .send(sessionPayload("Em trial"));
      expect(res.status).toBe(201);
    });

    it("prof com assinatura 'past_due' → 402 (bloqueado)", async () => {
      const prof = await createTestProf(prisma, signToken, hashPassword, "prof");
      await prisma.profissional.update({ where: { id: prof.id }, data: { subscriptionStatus: "past_due" } });
      const res = await request(app)
        .post("/api/consent")
        .set("Authorization", `Bearer ${prof.token}`)
        .send(consentPayload);
      expect(res.status).toBe(402);
    });

    it("GET /api/billing/status com billing ligado reflete o status do banco", async () => {
      const prof = await createTestProf(prisma, signToken, hashPassword, "prof");
      await prisma.profissional.update({ where: { id: prof.id }, data: { subscriptionStatus: "active" } });
      const res = await request(app).get("/api/billing/status").set("Authorization", `Bearer ${prof.token}`);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ hasBilling: true, status: "active", active: true });
    });

    it("admin com billing ligado → active:true (nunca vê a tela de assinar)", async () => {
      const admin = await createTestProf(prisma, signToken, hashPassword, "admin");
      const res = await request(app).get("/api/billing/status").set("Authorization", `Bearer ${admin.token}`);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ hasBilling: true, active: true, status: "admin" });
    });

    it("GET (leitura) NÃO é bloqueado por billing — prof sem assinatura lê /api/pacientes", async () => {
      const prof = await createTestProf(prisma, signToken, hashPassword, "prof");
      const res = await request(app).get("/api/pacientes").set("Authorization", `Bearer ${prof.token}`);
      expect(res.status).toBe(200);
    });
  });
});
