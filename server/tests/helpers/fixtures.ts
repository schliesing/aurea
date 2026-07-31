// Fixtures compartilhadas: criar profissionais de teste (com senha real via bcrypt) e limpar
// as tabelas entre testes. Import sempre dinâmico (ver tests/setup-env.ts).

import type { PrismaClient } from "@prisma/client";

export type TestRole = "admin" | "prof" | "view";

export interface TestProf {
  id: string;
  nome: string;
  email: string;
  role: TestRole;
  senha: string;
  token: string;
}

let seq = 0;

/** Cria um profissional real no banco de teste (senha hasheada) e devolve o JWT já assinado. */
export async function createTestProf(
  prisma: PrismaClient,
  signToken: (u: { id: string; nome: string; role: TestRole; tv: number }) => string,
  hashPassword: (s: string) => Promise<string>,
  role: TestRole,
  overrides: Partial<{
    nome: string;
    email: string;
    senha: string;
    ativo: boolean;
    tokenVersion: number;
    betaTester: boolean;
    betaExpiraEm: Date | null;
    betaIpFixado: string | null;
  }> = {},
): Promise<TestProf> {
  seq += 1;
  const nome = overrides.nome ?? `Teste ${role} ${seq}`;
  const email = overrides.email ?? `teste.${role}.${seq}@example.com`;
  const senha = overrides.senha ?? "senha-forte-123";
  const tokenVersion = overrides.tokenVersion ?? 0;

  const prof = await prisma.profissional.create({
    data: {
      nome,
      email,
      senhaHash: await hashPassword(senha),
      role,
      ativo: overrides.ativo ?? true,
      tokenVersion,
      betaTester: overrides.betaTester ?? false,
      betaExpiraEm: overrides.betaExpiraEm ?? null,
      betaIpFixado: overrides.betaIpFixado ?? null,
    },
  });

  const token = signToken({ id: prof.id, nome: prof.nome, role, tv: tokenVersion });
  return { id: prof.id, nome, email, role, senha, token };
}

/** Limpa todas as tabelas de negócio (preserva o schema) — usar em beforeEach/afterEach. */
export async function resetDb(prisma: PrismaClient): Promise<void> {
  await prisma.foto.deleteMany();
  await prisma.sessao.deleteMany();
  await prisma.consent.deleteMany();
  await prisma.paciente.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.systemState.deleteMany();
  await prisma.loginAttempt.deleteMany();
  await prisma.telemetriaEvento.deleteMany();
  await prisma.betaAtividade.deleteMany();
  await prisma.profissional.deleteMany();
}
