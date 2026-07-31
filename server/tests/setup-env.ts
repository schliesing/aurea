// setupFiles do Vitest — roda ANTES do corpo de cada test file, no mesmo processo/contexto.
// Define as env vars obrigatórias do backend ANTES de qualquer import de módulo da aplicação.
//
// IMPORTANTE: `src/db.ts` faz `export const prisma = new PrismaClient()` no top-level — o
// Prisma Client lê DATABASE_URL do ambiente no momento em que o módulo é importado pela
// primeira vez. Por isso os test files NUNCA devem fazer `import { app } from "../src/..."`
// estático (import ESM é hoisted, executaria antes deste setupFile terminar); em vez disso,
// usam `await import(...)` dinâmico dentro de beforeAll, depois que este arquivo já rodou.

process.env.DATABASE_URL = "file:/tmp/aurea-test.db";
process.env.PHOTO_ENCRYPTION_KEY = "a".repeat(64); // 32 bytes hex (fixo — determinístico p/ teste)
process.env.JWT_SECRET = "test-jwt-secret-aurea-0123456789abcdef"; // ≥32 chars
process.env.STORAGE_DIR = "/tmp/aurea-test-storage";
process.env.PHOTO_RETENTION_DAYS = "30";
process.env.DEPLOY_ENV = "development"; // nunca "production" em teste
process.env.PORT = "0";

// Isolamento de BILLING: um módulo da app faz `import "dotenv/config"`, que carrega o `.env`
// real (em produção com `STRIPE_SECRET_KEY=sk_live_…`) quando o app é importado no beforeAll —
// DEPOIS deste setup. Se apenas deletássemos a chave aqui, o dotenv a repreencheria (ele só
// preenche o que está AUSENTE). Por isso setamos STRING VAZIA: a chave "existe" (dotenv não
// sobrescreve) mas `hasBilling()` = Boolean("") = false → billing DORMENTE em TODO teste.
// Assim a suíte não depende do segredo de produção. billing.test.ts liga/desliga por conta própria.
process.env.STRIPE_SECRET_KEY = "";
process.env.STRIPE_PRICE_ID = "";
process.env.STRIPE_WEBHOOK_SECRET = "";
process.env.STRIPE_TRIAL_DAYS = "";
