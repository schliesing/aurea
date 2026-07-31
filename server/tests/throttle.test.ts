// Rate-limit de login PERSISTENTE (Fase 1 da auditoria): 5 falhas por IP+identificador em 15min
// bloqueiam por 15min, e o estado vive no banco (sobrevive a restart — antes era Map em memória).
// Bate nas rotas HTTP reais via supertest.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import type { PrismaClient } from "@prisma/client";
import { createTestProf, resetDb } from "./helpers/fixtures";

describe("rate-limit de login (persistente)", () => {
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

  it("bloqueia com 429 após 5 tentativas falhas e persiste o bloqueio no banco", async () => {
    const prof = await createTestProf(prisma, signToken, hashPassword, "prof");

    for (let i = 0; i < 5; i++) {
      const r = await request(app).post("/api/auth/login").send({ email: prof.email, senha: "errada" });
      expect(r.status).toBe(401);
    }

    // 6ª tentativa cai no bloqueio, antes mesmo de checar a senha
    const bloqueada = await request(app).post("/api/auth/login").send({ email: prof.email, senha: "errada" });
    expect(bloqueada.status).toBe(429);
    expect(bloqueada.body.error).toMatch(/muitas tentativas/i);

    // mesmo com a senha CORRETA continua bloqueada (o gate precede a verificação)
    const comSenhaCerta = await request(app).post("/api/auth/login").send({ email: prof.email, senha: prof.senha });
    expect(comSenhaCerta.status).toBe(429);

    // e o estado está persistido (não é só memória)
    const rec = await prisma.loginAttempt.findFirst({ where: { key: { contains: prof.email } } });
    expect(rec).not.toBeNull();
    expect(rec!.count).toBeGreaterThanOrEqual(5);
    expect(rec!.blockedUntil).toBeTruthy();
    expect(rec!.blockedUntil!.getTime()).toBeGreaterThan(Date.now());
  });

  it("um login bem-sucedido zera o contador (remove o registro)", async () => {
    const prof = await createTestProf(prisma, signToken, hashPassword, "prof");

    // 3 falhas — abaixo do limite, ainda não bloqueia
    for (let i = 0; i < 3; i++) {
      await request(app).post("/api/auth/login").send({ email: prof.email, senha: "errada" });
    }
    const naoBloqueado = await prisma.loginAttempt.findFirst({ where: { key: { contains: prof.email } } });
    expect(naoBloqueado?.count).toBe(3);

    const ok = await request(app).post("/api/auth/login").send({ email: prof.email, senha: prof.senha });
    expect(ok.status).toBe(200);

    const rec = await prisma.loginAttempt.findFirst({ where: { key: { contains: prof.email } } });
    expect(rec).toBeNull();
  });

  it("contas diferentes não compartilham o mesmo balde de tentativas", async () => {
    const a = await createTestProf(prisma, signToken, hashPassword, "prof");
    const b = await createTestProf(prisma, signToken, hashPassword, "prof");

    // esgota o A
    for (let i = 0; i < 5; i++) {
      await request(app).post("/api/auth/login").send({ email: a.email, senha: "errada" });
    }
    const aBloqueado = await request(app).post("/api/auth/login").send({ email: a.email, senha: a.senha });
    expect(aBloqueado.status).toBe(429);

    // B segue livre e loga normalmente
    const bOk = await request(app).post("/api/auth/login").send({ email: b.email, senha: b.senha });
    expect(bOk.status).toBe(200);
  });
});
