// Rotas de billing do profissional logado. Checkout = Stripe (assinatura com cartão
// na hora; o MENSAL tem trial de 7 dias — R$0 nos 7 dias, cobra no dia 7 se não
// cancelar). Cancelamento self-service pelo Billing Portal do Stripe. O webhook
// (stripe-webhook.ts) atualiza o subscriptionStatus local.

import { Router, type Response } from "express";
import { prisma } from "../db";
import { appendAudit } from "../audit";
import type { AuthedRequest } from "../auth";
import {
  getStripe,
  hasBilling,
  stripePriceId,
  stripePriceAnnual,
  stripeTrialDays,
  stripePortalConfigId,
  appPublicUrl,
} from "../stripe";

export const billingRouter = Router();

const ACTIVE_SUB_STATUSES = new Set(["active", "trialing"]);
// Valores exibidos no portão de assinatura (espelham os prices do Stripe).
const MONTHLY_AMOUNT = 597;
const ANNUAL_AMOUNT = 5373;

// GET /billing/status — situação da assinatura do profissional logado.
billingRouter.get("/billing/status", async (req: AuthedRequest, res: Response) => {
  if (!hasBilling()) {
    return res.json({ hasBilling: false, status: "none", currentPeriodEnd: null, active: true });
  }
  // Admin (dono/operador) nunca é barrado por assinatura — espelha requireActiveSubscription.
  if (req.user?.role === "admin") {
    return res.json({ hasBilling: true, status: "admin", currentPeriodEnd: null, active: true });
  }
  const prof = await prisma.profissional.findUnique({
    where: { id: req.user!.id },
    select: { subscriptionStatus: true, subscriptionCurrentPeriodEnd: true },
  });
  const status = prof?.subscriptionStatus ?? "none";
  return res.json({
    hasBilling: true,
    status,
    currentPeriodEnd: prof?.subscriptionCurrentPeriodEnd?.toISOString() ?? null,
    active: ACTIVE_SUB_STATUSES.has(status),
  });
});

// GET /billing/plan — dados dos dois ciclos para o portão de assinatura.
billingRouter.get("/billing/plan", async (_req: AuthedRequest, res: Response) => {
  return res.json({
    plan: {
      amount: MONTHLY_AMOUNT,
      annualAmount: ANNUAL_AMOUNT,
      currency: "brl",
      interval: "month",
      annualInterval: "year",
      // trial só no mensal (o anual é cobrança única) — o front já lê trialDays só no mensal.
      trialDays: stripeTrialDays() ?? null,
    },
  });
});

// POST /billing/checkout — cria a sessão de Checkout do Stripe e devolve a URL.
// Cartão coletado na hora; mensal com trial de 7 dias (R$0 até o dia 7).
billingRouter.post("/billing/checkout", async (req: AuthedRequest, res: Response) => {
  const stripe = getStripe();
  if (!hasBilling() || !stripe) return res.status(503).json({ error: "billing não configurado" });
  const profId = req.user!.id;
  const cycle: "monthly" | "annual" = req.body?.cycle === "annual" ? "annual" : "monthly";
  const priceId = cycle === "annual" ? stripePriceAnnual() : stripePriceId();
  if (!priceId) return res.status(503).json({ error: "preço não configurado" });

  try {
    const prof = await prisma.profissional.findUnique({
      where: { id: profId },
      select: { id: true, email: true, stripeCustomerId: true },
    });
    if (!prof) return res.status(404).json({ error: "profissional não encontrado" });

    const base = appPublicUrl();
    const trialDays = cycle === "monthly" ? stripeTrialDays() : undefined; // trial só no mensal
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      client_reference_id: prof.id,
      ...(prof.stripeCustomerId
        ? { customer: prof.stripeCustomerId }
        : { customer_email: prof.email ?? undefined }),
      subscription_data: {
        ...(trialDays ? { trial_period_days: trialDays } : {}),
        metadata: { profissionalId: prof.id },
      },
      metadata: { profissionalId: prof.id },
      allow_promotion_codes: true,
      success_url: `${base}/?assinatura=ok`,
      cancel_url: `${base}/?assinatura=cancelada`,
    });
    await appendAudit({ action: "BILLING_CHECKOUT", dataType: `stripe_${cycle}`, profissionalId: profId, ip: req.ip });
    return res.json({ url: session.url, cycle });
  } catch (e) {
    await appendAudit({
      action: "BILLING_CHECKOUT",
      dataType: "assinatura",
      profissionalId: profId,
      ip: req.ip,
      result: "FAILURE",
      failureReason: e instanceof Error ? e.message : "erro",
    });
    return res.status(502).json({ error: "falha ao iniciar checkout" });
  }
});

// POST /billing/portal — Billing Portal do Stripe (gerenciar/cancelar assinatura).
billingRouter.post("/billing/portal", async (req: AuthedRequest, res: Response) => {
  const stripe = getStripe();
  if (!hasBilling() || !stripe) return res.status(503).json({ error: "billing não configurado" });
  const prof = await prisma.profissional.findUnique({
    where: { id: req.user!.id },
    select: { stripeCustomerId: true },
  });
  if (!prof?.stripeCustomerId) return res.status(404).json({ error: "sem assinatura para gerenciar" });
  try {
    const cfg = stripePortalConfigId();
    const session = await stripe.billingPortal.sessions.create({
      customer: prof.stripeCustomerId,
      return_url: `${appPublicUrl()}/`,
      ...(cfg ? { configuration: cfg } : {}),
    });
    return res.json({ url: session.url });
  } catch (e) {
    await appendAudit({
      action: "BILLING_PORTAL",
      dataType: "assinatura",
      profissionalId: req.user!.id,
      ip: req.ip,
      result: "FAILURE",
      failureReason: e instanceof Error ? e.message : "erro",
    });
    return res.status(502).json({ error: "não foi possível abrir o gerenciamento" });
  }
});
