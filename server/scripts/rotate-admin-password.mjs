// Rotação segura da senha do administrador inicial.
// - gera senha aleatória forte sem imprimir o valor;
// - invalida as sessões do administrador;
// - exige troca no próximo login;
// - atualiza SEED_ADMIN_PASSWORD para não deixar a credencial antiga no ambiente;
// - guarda a credencial provisória em arquivo root-only fora do repositório.

import { randomBytes } from "node:crypto";
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const here = dirname(fileURLToPath(import.meta.url));
const envPath = join(here, "..", ".env");
loadEnv({ path: envPath });

const email = (process.env.SEED_ADMIN_EMAIL ?? "schliesing@licitatech.online").toLowerCase();
const senha = randomBytes(24).toString("base64url");
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const recoveryDir = "/root/.secrets/scanner-clinico";
const recoveryPath = join(recoveryDir, `admin-provisorio-${stamp}.txt`);

const prisma = new PrismaClient();
try {
  const admin = await prisma.profissional.findUnique({ where: { email } });
  if (!admin || admin.role !== "admin" || !admin.ativo) {
    throw new Error(`administrador ativo não encontrado: ${email}`);
  }

  await prisma.$transaction([
    prisma.profissional.update({
      where: { id: admin.id },
      data: {
        senhaHash: await bcrypt.hash(senha, 12),
        mustChangePw: true,
        tokenVersion: { increment: 1 },
      },
    }),
    prisma.systemState.upsert({
      where: { id: "singleton" },
      update: { credenciaisRotacionadasEm: new Date() },
      create: { id: "singleton", credenciaisRotacionadasEm: new Date() },
    }),
  ]);

  const linhas = readFileSync(envPath, "utf8").split("\n");
  let achou = false;
  const out = linhas.map((linha) => {
    if (/^\s*SEED_ADMIN_PASSWORD\s*=/.test(linha)) {
      achou = true;
      return `SEED_ADMIN_PASSWORD=${senha}`;
    }
    return linha;
  });
  if (!achou) out.push(`SEED_ADMIN_PASSWORD=${senha}`);
  const tempEnv = `${envPath}.tmp-${process.pid}`;
  writeFileSync(tempEnv, out.join("\n"), { mode: 0o600 });
  chmodSync(tempEnv, 0o600);
  renameSync(tempEnv, envPath);

  mkdirSync(recoveryDir, { recursive: true, mode: 0o700 });
  writeFileSync(
    recoveryPath,
    `Áurea / Scanner Facial\nUsuário: ${email}\nSenha provisória: ${senha}\nGerada em: ${new Date().toISOString()}\nTroca obrigatória no próximo login.\n`,
    { mode: 0o600 },
  );
  chmodSync(recoveryPath, 0o600);

  console.log("✅ Senha administrativa rotacionada; sessões do administrador invalidadas.");
  console.log(`Credencial provisória salva com permissão 600 em: ${recoveryPath}`);
} finally {
  await prisma.$disconnect();
}
