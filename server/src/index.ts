// Servidor do Scanner Clínico (Express). NÃO roda visão — só persiste, audita e
// criptografa. Autenticação REAL por login (bcrypt) + sessão JWT; RBAC por papel. A foto
// chega cifrável e nunca é logada.

import "dotenv/config";
import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import { sessionsRouter } from "./routes/sessions";
import { consentRouter } from "./routes/consent";
import { authRouter } from "./routes/auth";
import { adminRouter } from "./routes/admin";
import { perfilRouter } from "./routes/perfil";
import { billingRouter } from "./routes/billing";
import { telemetriaRouter } from "./routes/telemetria";
import { mountStripeWebhook } from "./routes/stripe-webhook";
import { asaasInternalRouter } from "./routes/asaas-internal";
import { requireAuth } from "./auth";
import { betaMonitor } from "./middleware/beta-monitor";
import { verifyChain, appendAudit } from "./audit";
import { startPurgeJob } from "./jobs/purge";
import { prisma } from "./db";

// Rede de segurança: uma rejeição de promessa não-tratada (ex.: erro de banco numa rota async
// que escapou do try/catch) jamais pode derrubar o servidor inteiro — uma clínica com um
// problema pontual não pode tirar todas as outras do ar. Logamos ALTO (não silenciamos) e
// seguimos servindo. O tratamento correto continua sendo o try/catch por rota; isto é só o colchão.
process.on("unhandledRejection", (reason) => {
  console.error("[unhandledRejection] requisição isolada falhou sem tratamento — servidor segue no ar:", reason);
});

const PORT = Number(process.env.PORT ?? 7600);

// validação de boot: chave de criptografia + segredo do JWT obrigatórios
const keyLen = Buffer.from(process.env.PHOTO_ENCRYPTION_KEY ?? "", "hex").length;
if (keyLen !== 32) {
  console.error("FATAL: PHOTO_ENCRYPTION_KEY ausente/ inválida (32 bytes hex).");
  process.exit(1);
}
if ((process.env.JWT_SECRET ?? "").length < 32) {
  console.error("FATAL: JWT_SECRET ausente/curto (≥32 chars).");
  process.exit(1);
}

const app = express();
// Evita divulgar a tecnologia/versão do backend em cada resposta.
app.disable("x-powered-by");
// 1 hop confiável (o nginx local em scanner.licitatech.online). `true` confiava em
// QUALQUER X-Forwarded-For — o express-rate-limit rejeita (ERR_ERL_PERMISSIVE_TRUST_PROXY)
// porque um cliente podia forjar o header e furar o rate-limit por IP.
app.set("trust proxy", 1);
app.use(
  cors({
    // regex ANCORADAS (^...$): sem a âncora inicial, `evil-scanner.licitatech.online` casaria.
    origin: [/^https:\/\/scanner\.licitatech\.online$/, /^https?:\/\/localhost(:\d+)?$/],
    credentials: false,
  }),
);

// Webhook do Stripe montado ANTES do express.json() global: precisa do corpo CRU (Buffer)
// para a verificação de assinatura HMAC. É PÚBLICO (não passa por requireAuth). Se as chaves
// do Stripe não existirem, o handler responde 503 (billing dormente). Ver stripe-webhook.ts.
mountStripeWebhook(app);

app.use(express.json({ limit: "30mb" })); // base64 das fotos
app.use(asaasInternalRouter);

// Health REAL: valida o banco (a causa nº1 de "no ar mas quebrado" — ex.: schema
// dessincronizado, P2022 de 2026-07-03). 503 quando degradado, p/ monitor externo
// e load-balancer verem o problema ANTES do cliente. O serviço de visão (:7620)
// tem /health próprio via nginx (/profile-api/health) — não é dependência daqui.
app.get("/api/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return res.json({ ok: true, service: "aurea-server", database: "ok" });
  } catch {
    return res.status(503).json({ ok: false, service: "aurea-server", database: "down" });
  }
});

// rate-limit por IP em toda a API (definido DEPOIS do /health p/ não limitar o healthcheck):
// corta exfiltração em massa (baixar sessões/fotos decifradas em loop) e DoS. Limite generoso
// p/ não atrapalhar o uso clínico normal. O login também herda isto, além do throttle próprio.
app.use(
  "/api",
  rateLimit({
    windowMs: 60_000,
    limit: 300,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "muitas requisições — tente novamente em instantes" },
  }),
);

// login é público (precede a barreira de auth); o resto exige JWT válido
app.use("/api", authRouter);
app.use("/api", requireAuth);
// monitoramento do beta-tester: LOGO APÓS o requireAuth (precisa do req.betaTester marcado
// lá) e ANTES dos routers de negócio — registra toda request autenticada de conta beta.
app.use("/api", betaMonitor);

app.use("/api", sessionsRouter);
app.use("/api", consentRouter);
app.use("/api", telemetriaRouter); // ANTES do adminRouter (não é rota de admin; sem gate de assinatura)
// perfil e billing ANTES do adminRouter: o adminRouter aplica requireRole("admin") a tudo que
// passa por ele (adminRouter.use(requireRole("admin")) sem path intercepta o que vem depois);
// montar rotas acessíveis a qualquer papel (perfil, billing) depois faria elas caírem no gate
// de admin e retornarem 403. Ordem = mesma proteção de sessions/consent.
app.use("/api", perfilRouter);
app.use("/api", billingRouter);
app.use("/api", adminRouter);

// integridade da trilha de auditoria
app.get("/api/audit/verify", async (_req, res) => {
  res.json(await verifyChain());
});

// erro genérico (não vaza detalhe sensível)
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  void appendAudit({ action: "DATA_ACCESS", result: "FAILURE", failureReason: err instanceof Error ? err.message : "erro" });
  res.status(500).json({ error: "erro interno" });
});

// aviso (não-fatal) de credenciais nunca rotacionadas desde o deploy — visibilidade, não bloqueio.
async function warnIfCredentialsNeverRotated(): Promise<void> {
  if ((process.env.DEPLOY_ENV ?? "development") !== "production") return;
  try {
    const st = await prisma.systemState.findUnique({ where: { id: "singleton" } });
    if (!st?.credenciaisRotacionadasEm) {
      console.warn(
        "⚠️ produção sem rotação de credencial registrada desde o deploy — ver aba Segurança no admin.",
      );
    }
  } catch {
    // não impede o boot por causa de um aviso
  }
}

app.listen(PORT, () => {
  console.log(`aurea-server ouvindo em :${PORT}`);
  startPurgeJob();
  void warnIfCredentialsNeverRotated();
});
