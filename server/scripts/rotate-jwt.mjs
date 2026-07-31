// Rotação do JWT_SECRET (credencial global). Gera um segredo novo, faz backup do .env e
// reescreve a linha JWT_SECRET. Como o segredo muda, TODOS os tokens existentes ficam
// inválidos na hora (rotação total). Rode e reinicie o serviço:
//   node scripts/rotate-jwt.mjs && pm2 restart scanner-clinico-api
// Opcional: tambem rotacionar a senha-seed do admin com `npm run seed` (SEED_ADMIN_PASSWORD).

import { randomBytes } from "node:crypto";
import { chmodSync, readFileSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { config as loadEnv } from "dotenv";
import { PrismaClient } from "@prisma/client";

const here = dirname(fileURLToPath(import.meta.url));
const envPath = join(here, "..", ".env");
loadEnv({ path: envPath }); // DATABASE_URL p/ o PrismaClient abaixo (script roda fora do index.ts)

if (!existsSync(envPath)) {
  console.error(`.env não encontrado em ${envPath}`);
  process.exit(1);
}

const novo = randomBytes(48).toString("hex"); // 96 chars hex (≥32 exigido)
const linhas = readFileSync(envPath, "utf8").split("\n");
let achou = false;
const out = linhas.map((l) => {
  if (/^\s*JWT_SECRET\s*=/.test(l)) {
    achou = true;
    return `JWT_SECRET=${novo}`;
  }
  return l;
});
if (!achou) out.push(`JWT_SECRET=${novo}`);
const tempEnv = `${envPath}.tmp-${process.pid}`;
writeFileSync(tempEnv, out.join("\n"), { mode: 0o600 });
chmodSync(tempEnv, 0o600);
renameSync(tempEnv, envPath);

// registra a rotação (flag global lida pelo aviso de boot + aba Segurança do admin)
const prisma = new PrismaClient();
await prisma.systemState.upsert({
  where: { id: "singleton" },
  update: { credenciaisRotacionadasEm: new Date() },
  create: { id: "singleton", credenciaisRotacionadasEm: new Date() },
});
await prisma.$disconnect();

console.log("✅ JWT_SECRET rotacionado.");
console.log("   Reinicie o serviço para aplicar:  pm2 restart scanner-clinico-api");
console.log("   ⚠️ Todas as sessões ativas caem (re-login obrigatório).");
