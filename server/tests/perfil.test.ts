// Perfil da clínica (/me/perfil): cada profissional lê/edita SÓ o próprio perfil (via
// req.user.id — nunca aceita id de outro). Cobre: GET vazio, PUT salva + marca
// perfilCompletoEm no 1º preenchimento, isolamento entre profissionais, e o limite de
// tamanho do logo (400). Bate nas rotas reais via supertest.

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import type { PrismaClient } from "@prisma/client";
import { createTestProf, resetDb, type TestProf } from "./helpers/fixtures";

const LOGO_PEQUENO = "data:image/png;base64,AAAABBBBCCCC";

describe("perfil da clínica (/me/perfil)", () => {
  let app: Express;
  let prisma: PrismaClient;
  let signToken: (u: { id: string; nome: string; role: "admin" | "prof" | "view"; tv: number }) => string;
  let hashPassword: (s: string) => Promise<string>;

  let profA: TestProf;
  let profB: TestProf;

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
  });

  afterAll(async () => {
    await resetDb(prisma);
    await prisma.$disconnect();
  });

  it("GET /me/perfil devolve o perfil (vazio) do profissional logado, sem senhaHash", async () => {
    const res = await request(app).get("/api/me/perfil").set("Authorization", `Bearer ${profA.token}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      nomeClinica: null,
      cnpj: null,
      responsavelTecnico: null,
      logoDataUrl: null,
      perfilCompletoEm: null,
    });
    expect(res.body).not.toHaveProperty("senhaHash");
  });

  it("PUT /me/perfil salva os campos e marca perfilCompletoEm no 1º preenchimento", async () => {
    const res = await request(app)
      .put("/api/me/perfil")
      .set("Authorization", `Bearer ${profA.token}`)
      .send({
        nomeClinica: "  Clínica Aurora  ", // deve ser trimado
        cnpj: "12.345.678/0001-99",
        responsavelTecnico: "Dra. Marina",
        registroConselho: "CRO-SP 54321",
        logoDataUrl: LOGO_PEQUENO,
      });
    expect(res.status).toBe(200);
    expect(res.body.nomeClinica).toBe("Clínica Aurora");
    expect(res.body.cnpj).toBe("12.345.678/0001-99");
    expect(res.body.logoDataUrl).toBe(LOGO_PEQUENO);
    expect(res.body.perfilCompletoEm).not.toBeNull();

    // persistiu no banco no profissional certo
    const doBanco = await prisma.profissional.findUnique({ where: { id: profA.id } });
    expect(doBanco?.nomeClinica).toBe("Clínica Aurora");
    expect(doBanco?.perfilCompletoEm).toBeInstanceOf(Date);
  });

  it("não re-marca perfilCompletoEm num segundo salvamento (mantém a 1ª data)", async () => {
    const primeiro = await request(app)
      .put("/api/me/perfil")
      .set("Authorization", `Bearer ${profA.token}`)
      .send({ nomeClinica: "Aurora" });
    const data1 = primeiro.body.perfilCompletoEm as string;
    expect(data1).not.toBeNull();

    const segundo = await request(app)
      .put("/api/me/perfil")
      .set("Authorization", `Bearer ${profA.token}`)
      .send({ nomeClinica: "Aurora Estética" });
    expect(segundo.body.perfilCompletoEm).toBe(data1); // inalterado
    expect(segundo.body.nomeClinica).toBe("Aurora Estética");
  });

  it("string vazia limpa o campo (normaliza para null)", async () => {
    await request(app).put("/api/me/perfil").set("Authorization", `Bearer ${profA.token}`).send({ telefone: "(11) 90000-0000" });
    const limpo = await request(app).put("/api/me/perfil").set("Authorization", `Bearer ${profA.token}`).send({ telefone: "" });
    expect(limpo.body.telefone).toBeNull();
  });

  it("um profissional só edita o PRÓPRIO perfil — PUT do A não afeta o B", async () => {
    // A e B salvam perfis distintos, cada um com seu token
    await request(app).put("/api/me/perfil").set("Authorization", `Bearer ${profA.token}`).send({ nomeClinica: "Clínica de A" });
    await request(app).put("/api/me/perfil").set("Authorization", `Bearer ${profB.token}`).send({ nomeClinica: "Clínica de B" });

    const aBanco = await prisma.profissional.findUnique({ where: { id: profA.id } });
    const bBanco = await prisma.profissional.findUnique({ where: { id: profB.id } });
    expect(aBanco?.nomeClinica).toBe("Clínica de A");
    expect(bBanco?.nomeClinica).toBe("Clínica de B"); // B intacto, não sobrescrito por A

    // e o GET de cada um devolve o seu
    const getA = await request(app).get("/api/me/perfil").set("Authorization", `Bearer ${profA.token}`);
    expect(getA.body.nomeClinica).toBe("Clínica de A");
  });

  it("rejeita logo grande demais com 400", async () => {
    const logoGigante = "data:image/png;base64," + "A".repeat(600 * 1024);
    const res = await request(app)
      .put("/api/me/perfil")
      .set("Authorization", `Bearer ${profA.token}`)
      .send({ logoDataUrl: logoGigante });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/logo/i);
  });

  it("exige autenticação (401 sem token)", async () => {
    const res = await request(app).get("/api/me/perfil");
    expect(res.status).toBe(401);
  });
});
