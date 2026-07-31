// Emite (ou RE-emite) um acesso de BETA-TESTER (avaliação temporária, monitorada e amarrada
// ao primeiro IP que logar). UPSERT idempotente por e-mail:
//   - nome "Beta Tester", role "prof" (nunca admin), ativo;
//   - betaTester=true, betaExpiraEm = agora + dias, betaIpFixado SEMPRE resetado para null
//     (re-emitir o acesso solta o vínculo de IP — o próximo login fixa de novo);
//   - subscriptionStatus="active": o requireActiveSubscription lê esse campo FRESCO do banco
//     (não consulta o Stripe) e libera "active"/"trialing" — assim o beta passa no gate de
//     billing sem tocar no Stripe nem abrir bypass no código;
//   - tokenVersion++ na re-emissão: sessões antigas da conta caem na hora.
// Senha com o MESMO hashPassword do projeto (bcrypt, custo 11 — importado de src/auth).
//
// Uso: npx tsx scripts/create-beta.ts <email> <senha> [dias=7]

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";

const here = dirname(fileURLToPath(import.meta.url));
loadEnv({ path: join(here, "..", ".env") });

// imports dinâmicos DEPOIS do dotenv: src/db.ts instancia o PrismaClient no import e precisa
// de DATABASE_URL já definida (mesmo padrão dos testes).
const { prisma } = await import("../src/db");
const { hashPassword } = await import("../src/auth");

function uso(msg: string): never {
  console.error(`erro: ${msg}`);
  console.error("uso: npx tsx scripts/create-beta.ts <email> <senha> [dias=7]");
  process.exit(1);
}

const email = (process.argv[2] ?? "").trim().toLowerCase();
const senha = process.argv[3] ?? "";
const dias = Number(process.argv[4] ?? 7);

if (!email || !email.includes("@")) uso("informe um e-mail válido");
if (senha.length < 8) uso("a senha precisa ter no mínimo 8 caracteres");
if (!Number.isInteger(dias) || dias < 1 || dias > 365) uso("dias precisa ser um inteiro entre 1 e 365");

try {
  const betaExpiraEm = new Date(Date.now() + dias * 24 * 60 * 60 * 1000);
  const senhaHash = await hashPassword(senha);

  const dados = {
    nome: "Beta Tester",
    role: "prof",
    ativo: true,
    senhaHash,
    betaTester: true,
    betaExpiraEm,
    betaIpFixado: null, // re-emissão SEMPRE solta o IP — o próximo login fixa o novo
    subscriptionStatus: "active", // passa no requireActiveSubscription sem tocar no Stripe
  };

  const prof = await prisma.profissional.upsert({
    where: { email },
    update: { ...dados, tokenVersion: { increment: 1 } }, // derruba sessões antigas da conta
    create: { ...dados, email },
  });

  console.log("✅ acesso de beta-tester emitido:");
  console.log(`   id:       ${prof.id}`);
  console.log(`   email:    ${email}`);
  console.log(`   expira:   ${betaExpiraEm.toISOString()} (${dias} dia(s))`);
  console.log("   IP:       será fixado no primeiro login bem-sucedido");
} catch (e) {
  console.error("falha ao emitir o acesso de beta-tester:", e instanceof Error ? e.message : e);
  process.exit(1);
} finally {
  await prisma.$disconnect();
}
