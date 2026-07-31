// Webhook do Stripe — PÚBLICO (não passa por requireAuth). Sincroniza o estado da assinatura
// para o Profissional. Dois cuidados críticos:
//
//  1) RAW BODY: a verificação de assinatura (constructEvent) exige o corpo CRU (Buffer). Por
//     isso este handler é montado com `express.raw()` ANTES do `express.json()` global — ver
//     mountStripeWebhook() e o uso em index.ts. Se o corpo chegar já parseado (objeto), a
//     verificação falha com "No signatures found matching the expected signature".
//
//  2) IDEMPOTÊNCIA: o Stripe reenvia eventos. Reprocessar o MESMO evento não pode corromper
//     nada. Aqui isso é natural: toda escrita é um "set" do estado atual da assinatura
//     (status/id/período) achando o profissional por stripeCustomerId ou metadata.profissionalId
//     — reaplicar o mesmo evento resulta no mesmo estado (operação idempotente por natureza).

import type { Express, Request, Response } from "express";
import express from "express";
import Stripe from "stripe";
import { prisma } from "../db";
import { appendAudit } from "../audit";
import { getStripe, hasBilling, stripeWebhookSecret } from "../stripe";
import { sendAssinaturaAtiva } from "../email";

// Caminho relativo ao mount "/api" (index.ts monta este app-level route em /api/stripe/webhook).
export const STRIPE_WEBHOOK_PATH = "/api/stripe/webhook";

/** Extrai o timestamp (Date) do fim do período atual de uma subscription. */
function periodEndFromSubscription(sub: Stripe.Subscription): Date | null {
  // Na API 2026-06-24.dahlia, current_period_end vive em cada item (não no topo da subscription).
  // Pegamos o MAIOR entre os itens (fim do período pago mais distante).
  const ends = sub.items?.data?.map((i) => i.current_period_end).filter((n): n is number => typeof n === "number");
  if (!ends || ends.length === 0) return null;
  const max = Math.max(...ends);
  return new Date(max * 1000);
}

/** id do customer, seja ele string ou objeto expandido. */
function customerIdOf(customer: string | Stripe.Customer | Stripe.DeletedCustomer | null): string | null {
  if (!customer) return null;
  return typeof customer === "string" ? customer : customer.id;
}

/**
 * Atualiza o Profissional a partir de uma subscription. Acha o dono por stripeCustomerId ou,
 * como reforço, por metadata.profissionalId. Se não achar nenhum, ignora silenciosamente
 * (evento de outra conta/ambiente) — não é erro do nosso lado.
 */
async function applySubscription(sub: Stripe.Subscription): Promise<void> {
  const customerId = customerIdOf(sub.customer);
  const metaProfId = typeof sub.metadata?.profissionalId === "string" ? sub.metadata.profissionalId : undefined;

  const prof =
    (customerId
      ? await prisma.profissional.findUnique({ where: { stripeCustomerId: customerId }, select: { id: true } })
      : null) ??
    (metaProfId
      ? await prisma.profissional.findUnique({ where: { id: metaProfId }, select: { id: true } })
      : null);
  if (!prof) return;

  await prisma.profissional.update({
    where: { id: prof.id },
    data: {
      subscriptionStatus: sub.status,
      stripeSubscriptionId: sub.id,
      subscriptionCurrentPeriodEnd: periodEndFromSubscription(sub),
      // garante o vínculo do customer caso a conta só tivesse sido achada por metadata
      ...(customerId ? { stripeCustomerId: customerId } : {}),
    },
  });
}

/**
 * checkout.session.completed nem sempre traz a subscription expandida. Se vier só o id,
 * buscamos a subscription para gravar status/período corretos. Se não houver subscription
 * (checkout não-assinatura), apenas garante o vínculo do customer ao profissional.
 */
async function applyCheckoutSession(stripe: Stripe, session: Stripe.Checkout.Session): Promise<void> {
  const profId = session.client_reference_id ?? (typeof session.metadata?.profissionalId === "string" ? session.metadata.profissionalId : undefined);
  const customerId = customerIdOf(session.customer);
  const subField = session.subscription;
  const subId = typeof subField === "string" ? subField : subField?.id;

  if (subId) {
    const sub = await stripe.subscriptions.retrieve(subId);
    // reforça o metadata.profissionalId a partir do client_reference_id se o Stripe não o tiver
    if (profId && typeof sub.metadata?.profissionalId !== "string") {
      sub.metadata = { ...(sub.metadata ?? {}), profissionalId: profId };
    }
    await applySubscription(sub);
  } else if (profId && customerId) {
    // Sem subscription no evento: ao menos vincula o customer ao profissional (por id).
    await prisma.profissional
      .update({ where: { id: profId }, data: { stripeCustomerId: customerId } })
      .catch(() => undefined);
  }

  // Confirmação de assinatura por e-mail (best-effort — nunca quebra o webhook).
  try {
    const where = customerId ? { stripeCustomerId: customerId } : profId ? { id: profId } : null;
    if (where) {
      const prof = await prisma.profissional.findFirst({ where, select: { email: true, nome: true } });
      if (prof?.email) void sendAssinaturaAtiva(prof.email, prof.nome);
    }
  } catch {
    /* e-mail é opcional; ignora falhas */
  }
}

/** Handler bruto do webhook (recebe req com body Buffer graças ao express.raw()). */
export async function handleStripeWebhook(req: Request, res: Response): Promise<void> {
  const stripe = getStripe();
  const secret = stripeWebhookSecret();
  if (!hasBilling() || !stripe || !secret) {
    res.status(503).json({ error: "billing não configurado" });
    return;
  }

  const sig = req.header("stripe-signature") ?? "";
  let event: Stripe.Event;
  try {
    // req.body é um Buffer (express.raw). constructEvent valida a assinatura HMAC.
    event = stripe.webhooks.constructEvent(req.body as Buffer, sig, secret);
  } catch (e) {
    await appendAudit({
      action: "BILLING_WEBHOOK",
      dataType: "assinatura",
      ip: req.ip,
      result: "FAILURE",
      failureReason: e instanceof Error ? e.message : "assinatura inválida",
    }).catch(() => undefined);
    res.status(400).json({ error: "assinatura inválida" });
    return;
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
        await applyCheckoutSession(stripe, event.data.object as Stripe.Checkout.Session);
        break;
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await applySubscription(event.data.object as Stripe.Subscription);
        break;
      default:
        // Evento que não nos interessa — 200 mesmo assim (senão o Stripe fica reenviando).
        break;
    }
    await appendAudit({ action: "BILLING_WEBHOOK", dataType: event.type, ip: req.ip }).catch(() => undefined);
    res.json({ received: true });
  } catch (e) {
    await appendAudit({
      action: "BILLING_WEBHOOK",
      dataType: event.type,
      ip: req.ip,
      result: "FAILURE",
      failureReason: e instanceof Error ? e.message : "erro ao processar",
    }).catch(() => undefined);
    // 500 → o Stripe reenvia depois (idempotente, reprocessar é seguro).
    res.status(500).json({ error: "erro ao processar webhook" });
  }
}

/**
 * Monta a rota do webhook com parser CRU, ANTES de qualquer express.json() global.
 * Chamar isto no index.ts logo depois de criar o app e ANTES do app.use(express.json()).
 */
export function mountStripeWebhook(app: Express): void {
  app.post(STRIPE_WEBHOOK_PATH, express.raw({ type: "application/json" }), handleStripeWebhook);
}
