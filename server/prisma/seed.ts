// Seed: cria o profissional administrador inicial (login real). A senha vem
// obrigatoriamente de SEED_ADMIN_PASSWORD; nunca existe fallback. Idempotente.

import "dotenv/config";
import { prisma } from "../src/db";
import { hashPassword } from "../src/auth";

async function main(): Promise<void> {
  const deployEnv = process.env.DEPLOY_ENV ?? "development";
  const senha = process.env.SEED_ADMIN_PASSWORD ?? "";
  if (!senha) {
    console.error("FATAL: SEED_ADMIN_PASSWORD não foi definida.");
    console.error("O seed nunca cria credenciais padrão; defina uma senha explícita no ambiente.");
    process.exit(1);
  }

  const email = (process.env.SEED_ADMIN_EMAIL ?? "schliesing@licitatech.online").toLowerCase();
  const nome = process.env.SEED_ADMIN_NOME ?? "schliesing";
  const senhaFraca = senha.length < 16 || senha.toLowerCase() === nome.toLowerCase() || senha.toLowerCase() === email;
  if (senhaFraca) {
    console.error(`FATAL: SEED_ADMIN_PASSWORD fraca para ${deployEnv} (mínimo 16 caracteres e diferente do usuário).`);
    process.exit(1);
  }

  const existing = await prisma.profissional.findUnique({ where: { email } });
  if (existing) {
    // garante que tem senha/role (caso a conta seja anterior ao login real)
    if (!existing.senhaHash) {
      await prisma.profissional.update({
        where: { id: existing.id },
        data: { senhaHash: await hashPassword(senha), role: existing.role ?? "admin" },
      });
      console.log(`Admin atualizado com senha: ${email}`);
    } else {
      console.log(`Admin já existe: ${email}`);
    }
    return;
  }

  const p = await prisma.profissional.create({
    data: { nome, email, senhaHash: await hashPassword(senha), role: "admin" },
  });
  console.log(`Admin criado: ${email} (id ${p.id}, papel admin).`);
  console.log("Senha definida exclusivamente via SEED_ADMIN_PASSWORD.");
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
