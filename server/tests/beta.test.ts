// Testes do mecanismo de BETA-TESTER: expiração e vínculo de IP no login, as mesmas travas
// por request no requireAuth (JWT dura 12h), monitoramento de atividade (BetaAtividade,
// best-effort no 'finish') e o endpoint admin de visualização. O app de teste usa
// `trust proxy: true`, então o X-Forwarded-For forja o req.ip — é assim que simulamos
// "outro dispositivo/rede".

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import type { PrismaClient } from "@prisma/client";
import { createTestProf, resetDb } from "./helpers/fixtures";

const IP_A = "203.0.113.10"; // IP fixado do beta
const IP_B = "198.51.100.99"; // "outro dispositivo/rede"

const futuro = (): Date => new Date(Date.now() + 24 * 60 * 60 * 1000);
const passado = (): Date => new Date(Date.now() - 60 * 1000);

type Atividade = NonNullable<Awaited<ReturnType<PrismaClient["betaAtividade"]["findFirst"]>>>;

describe("beta-tester", () => {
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

  /** A gravação de BetaAtividade é fire-and-forget no 'finish' — espera (com polling) o registro chegar. */
  async function waitAtividade(rota: string): Promise<Atividade | null> {
    for (let i = 0; i < 40; i++) {
      const row = await prisma.betaAtividade.findFirst({ where: { rota }, orderBy: { criadoEm: "desc" } });
      if (row) return row;
      await new Promise((r) => setTimeout(r, 50));
    }
    return null;
  }

  describe("login", () => {
    it("rejeita beta expirado com 403 e audita LOGIN_FAIL (beta_expirado)", async () => {
      const beta = await createTestProf(prisma, signToken, hashPassword, "prof", {
        betaTester: true,
        betaExpiraEm: passado(),
      });

      const res = await request(app)
        .post("/api/auth/login")
        .set("X-Forwarded-For", IP_A)
        .send({ email: beta.email, senha: beta.senha });

      expect(res.status).toBe(403);
      expect(res.body.error).toBe("Acesso de avaliação expirado");
      expect(res.body.token).toBeUndefined();

      const audit = await prisma.auditLog.findFirst({
        where: { action: "LOGIN_FAIL", failureReason: "beta_expirado" },
      });
      expect(audit).not.toBeNull();
    });

    it("fixa o IP do beta no PRIMEIRO login bem-sucedido", async () => {
      const beta = await createTestProf(prisma, signToken, hashPassword, "prof", {
        betaTester: true,
        betaExpiraEm: futuro(),
      });

      const res = await request(app)
        .post("/api/auth/login")
        .set("X-Forwarded-For", IP_A)
        .send({ email: beta.email, senha: beta.senha });

      expect(res.status).toBe(200);
      expect(typeof res.body.token).toBe("string");

      const noBanco = await prisma.profissional.findUnique({ where: { id: beta.id } });
      expect(noBanco?.betaIpFixado).toBe(IP_A);
    });

    it("bloqueia login de outro IP com 403 e audita LOGIN_FAIL (beta_ip_divergente)", async () => {
      const beta = await createTestProf(prisma, signToken, hashPassword, "prof", {
        betaTester: true,
        betaExpiraEm: futuro(),
      });
      // primeiro login fixa o IP A
      await request(app).post("/api/auth/login").set("X-Forwarded-For", IP_A).send({ email: beta.email, senha: beta.senha });

      // segundo acesso, de outra rede (X-Forwarded-For forjado — trust proxy true no app de teste)
      const res = await request(app)
        .post("/api/auth/login")
        .set("X-Forwarded-For", IP_B)
        .send({ email: beta.email, senha: beta.senha });

      expect(res.status).toBe(403);
      expect(res.body.error).toBe("Este acesso de avaliação está vinculado a outro dispositivo/rede");

      const audit = await prisma.auditLog.findFirst({
        where: { action: "LOGIN_FAIL", failureReason: "beta_ip_divergente" },
      });
      expect(audit).not.toBeNull();

      // o MESMO IP fixado continua logando normalmente
      const deNovo = await request(app)
        .post("/api/auth/login")
        .set("X-Forwarded-For", IP_A)
        .send({ email: beta.email, senha: beta.senha });
      expect(deNovo.status).toBe(200);
    });
  });

  describe("requireAuth (travas por request — o JWT dura 12h)", () => {
    it("bloqueia token VÁLIDO quando o IP diverge do fixado (403)", async () => {
      const beta = await createTestProf(prisma, signToken, hashPassword, "prof", {
        betaTester: true,
        betaExpiraEm: futuro(),
        betaIpFixado: IP_A,
      });

      const bloqueado = await request(app)
        .get("/api/pacientes")
        .set("X-Forwarded-For", IP_B)
        .set("Authorization", `Bearer ${beta.token}`);
      expect(bloqueado.status).toBe(403);
      expect(bloqueado.body.error).toBe("Este acesso de avaliação está vinculado a outro dispositivo/rede");

      // do IP fixado, o mesmo token funciona
      const ok = await request(app)
        .get("/api/pacientes")
        .set("X-Forwarded-For", IP_A)
        .set("Authorization", `Bearer ${beta.token}`);
      expect(ok.status).toBe(200);
    });

    it("bloqueia token VÁLIDO quando o beta expirou (401)", async () => {
      const beta = await createTestProf(prisma, signToken, hashPassword, "prof", {
        betaTester: true,
        betaExpiraEm: passado(),
        betaIpFixado: IP_A,
      });

      const res = await request(app)
        .get("/api/pacientes")
        .set("X-Forwarded-For", IP_A)
        .set("Authorization", `Bearer ${beta.token}`);

      expect(res.status).toBe(401);
      expect(res.body.error).toBe("Acesso de avaliação expirado");
    });
  });

  describe("monitoramento (BetaAtividade)", () => {
    it("grava a atividade do beta com método, rota sem query, status e IP", async () => {
      const beta = await createTestProf(prisma, signToken, hashPassword, "prof", {
        betaTester: true,
        betaExpiraEm: futuro(),
        betaIpFixado: IP_A,
      });

      const res = await request(app)
        .get("/api/pacientes?pagina=1")
        .set("X-Forwarded-For", IP_A)
        .set("Authorization", `Bearer ${beta.token}`);
      expect(res.status).toBe(200);

      const atividade = await waitAtividade("/api/pacientes");
      expect(atividade).not.toBeNull();
      expect(atividade?.profissionalId).toBe(beta.id);
      expect(atividade?.metodo).toBe("GET");
      expect(atividade?.rota).toBe("/api/pacientes"); // sem a query string
      expect(atividade?.status).toBe(200);
      expect(atividade?.erro).toBeNull();
      expect(atividade?.ip).toBe(IP_A);
    });

    it("captura a mensagem de erro quando a resposta é >= 400", async () => {
      const beta = await createTestProf(prisma, signToken, hashPassword, "prof", {
        betaTester: true,
        betaExpiraEm: futuro(),
        betaIpFixado: IP_A,
      });

      // beta é role "prof" — rota de admin devolve 403 { error: ... }
      const res = await request(app)
        .get("/api/admin/profissionais")
        .set("X-Forwarded-For", IP_A)
        .set("Authorization", `Bearer ${beta.token}`);
      expect(res.status).toBe(403);

      const atividade = await waitAtividade("/api/admin/profissionais");
      expect(atividade).not.toBeNull();
      expect(atividade?.status).toBe(403);
      expect(atividade?.erro).toBe("sem permissão para esta ação");
    });

    it("NÃO grava atividade de usuário que não é beta", async () => {
      const prof = await createTestProf(prisma, signToken, hashPassword, "prof");

      const res = await request(app)
        .get("/api/pacientes")
        .set("X-Forwarded-For", IP_A)
        .set("Authorization", `Bearer ${prof.token}`);
      expect(res.status).toBe(200);

      // fire-and-forget: dá um respiro antes de afirmar que nada foi gravado
      await new Promise((r) => setTimeout(r, 200));
      expect(await prisma.betaAtividade.count()).toBe(0);
    });
  });

  describe("GET /api/admin/beta-atividade", () => {
    it("devolve total, porStatus e eventos (mais recentes primeiro) para o admin", async () => {
      const admin = await createTestProf(prisma, signToken, hashPassword, "admin");
      const beta = await createTestProf(prisma, signToken, hashPassword, "prof", {
        betaTester: true,
        betaExpiraEm: futuro(),
        betaIpFixado: IP_A,
      });

      // semeia atividade direto no banco (determinístico — sem depender do 'finish')
      const antiga = new Date(Date.now() - 60 * 60 * 1000);
      await prisma.betaAtividade.createMany({
        data: [
          { profissionalId: beta.id, metodo: "GET", rota: "/api/pacientes", status: 200, ip: IP_A, criadoEm: antiga },
          { profissionalId: beta.id, metodo: "POST", rota: "/api/sessions", status: 201, ip: IP_A },
          { profissionalId: beta.id, metodo: "GET", rota: "/api/admin/audit", status: 403, erro: "sem permissão para esta ação", ip: IP_A },
        ],
      });

      const res = await request(app)
        .get("/api/admin/beta-atividade?dias=7")
        .set("Authorization", `Bearer ${admin.token}`);

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(3);
      expect(res.body.porStatus).toEqual({ "200": 1, "201": 1, "403": 1 });
      expect(res.body.eventos).toHaveLength(3);
      // mais recentes primeiro — a entrada de 1h atrás vem por último
      expect(res.body.eventos[2].rota).toBe("/api/pacientes");
    });

    it("exige papel admin (prof leva 403)", async () => {
      const prof = await createTestProf(prisma, signToken, hashPassword, "prof");
      const res = await request(app)
        .get("/api/admin/beta-atividade")
        .set("Authorization", `Bearer ${prof.token}`);
      expect(res.status).toBe(403);
    });
  });
});
