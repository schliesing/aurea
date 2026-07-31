// Monta um app Express para teste usando os MESMOS routers reais de src/index.ts (não
// reimplementa lógica nenhuma — só remove concerns de bootstrap de processo como app.listen).
// Import sempre dinâmico (chamado depois que tests/setup-env.ts já definiu as env vars).

import type { Express } from "express";

export async function buildTestApp(): Promise<Express> {
  const expressMod = await import("express");
  const corsMod = await import("cors");
  const express = expressMod.default;
  const cors = corsMod.default;

  const { sessionsRouter } = await import("../../src/routes/sessions");
  const { consentRouter } = await import("../../src/routes/consent");
  const { telemetriaRouter } = await import("../../src/routes/telemetria");
  const { authRouter } = await import("../../src/routes/auth");
  const { adminRouter } = await import("../../src/routes/admin");
  const { perfilRouter } = await import("../../src/routes/perfil");
  const { billingRouter } = await import("../../src/routes/billing");
  const { mountStripeWebhook } = await import("../../src/routes/stripe-webhook");
  const { asaasInternalRouter } = await import("../../src/routes/asaas-internal");
  const { requireAuth } = await import("../../src/auth");
  const { betaMonitor } = await import("../../src/middleware/beta-monitor");
  const { verifyChain } = await import("../../src/audit");

  const app = express();
  app.set("trust proxy", true);
  app.use(cors({ origin: [/scanner\.licitatech\.online$/, /localhost(:\d+)?$/], credentials: false }));

  // webhook do Stripe com corpo CRU, ANTES do express.json() global (igual ao index.ts real).
  mountStripeWebhook(app);

  app.use(express.json({ limit: "30mb" }));
  app.use(asaasInternalRouter);

  app.get("/api/health", (_req, res) => res.json({ ok: true, service: "aurea-server" }));

  app.use("/api", authRouter);
  app.use("/api", requireAuth);
  // monitoramento do beta-tester LOGO APÓS o requireAuth — mesma posição do index.ts real
  app.use("/api", betaMonitor);

  app.use("/api", sessionsRouter);
  app.use("/api", consentRouter);
  app.use("/api", telemetriaRouter);
  // perfil e billing ANTES do adminRouter (ver comentário em src/index.ts): evita o gate de admin.
  app.use("/api", perfilRouter);
  app.use("/api", billingRouter);
  app.use("/api", adminRouter);

  app.get("/api/audit/verify", async (_req, res) => {
    res.json(await verifyChain());
  });

  // mesmo handler de erro genérico do index.ts real
  app.use((_err: unknown, _req: import("express").Request, res: import("express").Response, _next: import("express").NextFunction) => {
    res.status(500).json({ error: "erro interno" });
  });

  return app;
}
