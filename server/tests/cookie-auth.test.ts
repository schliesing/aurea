// Sessão por cookie HttpOnly (Fase 1 da auditoria): o JWT deixa de precisar viver no JS do
// cliente (localStorage era legível por XSS). Login seta um cookie HttpOnly/SameSite=Strict e
// a sessão passa a funcionar SÓ com o cookie — o Authorization header segue aceito só para não
// quebrar sessões antigas na transição.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import type { PrismaClient } from "@prisma/client";
import { createTestProf, resetDb } from "./helpers/fixtures";

function pick(setCookie: string[] | string | undefined, name: string): string | undefined {
  const arr = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  return arr.find((c) => c.startsWith(`${name}=`));
}

describe("sessão por cookie HttpOnly", () => {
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

  it("login devolve um cookie HttpOnly e a sessão funciona só com ele (sem Authorization)", async () => {
    const prof = await createTestProf(prisma, signToken, hashPassword, "prof");

    const login = await request(app).post("/api/auth/login").send({ email: prof.email, senha: prof.senha });
    expect(login.status).toBe(200);

    const cookie = pick(login.headers["set-cookie"], "scanner_token");
    expect(cookie).toBeDefined();
    expect(cookie!).toMatch(/HttpOnly/i);
    expect(cookie!).toMatch(/SameSite=Strict/i);

    // usa SÓ o cookie, sem Authorization header
    const res = await request(app).get("/api/pacientes").set("Cookie", cookie!.split(";")[0]);
    expect(res.status).toBe(200);
  });

  it("sem cookie e sem header → 401", async () => {
    const res = await request(app).get("/api/pacientes");
    expect(res.status).toBe(401);
  });

  it("cookie com JWT inválido → 401", async () => {
    const res = await request(app).get("/api/pacientes").set("Cookie", "scanner_token=nao.e.um.jwt");
    expect(res.status).toBe(401);
  });

  it("logout apaga o cookie de sessão", async () => {
    const out = await request(app).post("/api/auth/logout");
    expect(out.status).toBe(200);
    const cleared = pick(out.headers["set-cookie"], "scanner_token");
    expect(cleared).toBeDefined();
    // clearCookie zera o valor e/ou expira no passado
    expect(cleared!).toMatch(/scanner_token=;|Expires=Thu, 01 Jan 1970/i);
  });

  it("Authorization header ainda autentica (compatibilidade durante a transição)", async () => {
    const prof = await createTestProf(prisma, signToken, hashPassword, "prof");
    const res = await request(app).get("/api/pacientes").set("Authorization", `Bearer ${prof.token}`);
    expect(res.status).toBe(200);
  });
});
