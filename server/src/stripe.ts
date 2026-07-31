// Integração Stripe ISOLADA e OPCIONAL (billing por assinatura). Inicialização LAZY: nada
// de Stripe é tocado no import nem no boot. Se STRIPE_SECRET_KEY não estiver setada, o
// app inteiro segue funcionando (billing dormente) — os endpoints de billing respondem 503.
// NUNCA fazer process.exit / crash por falta de chave aqui.

import Stripe from "stripe";

// API version fixada (a que o SDK 22.x já pinou). Fixar evita surpresas de comportamento
// quando a conta Stripe muda de versão padrão no painel.
export const STRIPE_API_VERSION = "2026-06-24.dahlia" as const;

// Singleton preguiçoso — só instancia no primeiro uso, e só se a chave existir.
let cached: Stripe | null = null;

/** true se a chave secreta do Stripe está configurada (billing habilitado). */
export function hasBilling(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

/**
 * Retorna o cliente Stripe (singleton) ou `null` se STRIPE_SECRET_KEY estiver ausente.
 * Chamadores DEVEM tratar o `null` (responder 503) — nunca assumir que existe.
 */
export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  if (!cached) {
    cached = new Stripe(key, { apiVersion: STRIPE_API_VERSION });
  }
  return cached;
}

/** Price ID da assinatura (recorrência). Necessário para o checkout. */
export function stripePriceId(): string | undefined {
  return process.env.STRIPE_PRICE_ID;
}

/** Price ID do ciclo ANUAL (STRIPE_PRICE_ANNUAL). undefined = anual indisponível. */
export function stripePriceAnnual(): string | undefined {
  return process.env.STRIPE_PRICE_ANNUAL;
}

/** Configuração do Billing Portal (STRIPE_PORTAL_CONFIG_ID) — cancelamento self-service. */
export function stripePortalConfigId(): string | undefined {
  return process.env.STRIPE_PORTAL_CONFIG_ID;
}

/** Dias de teste grátis antes da 1ª cobrança (STRIPE_TRIAL_DAYS). undefined = sem trial. */
export function stripeTrialDays(): number | undefined {
  const raw = process.env.STRIPE_TRIAL_DAYS;
  if (!raw) return undefined;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/** Segredo de verificação de assinatura do webhook (whsec_...). */
export function stripeWebhookSecret(): string | undefined {
  return process.env.STRIPE_WEBHOOK_SECRET;
}

/** URL pública do app (base dos redirects de checkout/portal). */
export function appPublicUrl(): string {
  return process.env.APP_PUBLIC_URL ?? "https://scanner.licitatech.online";
}

// Reset do singleton — SOMENTE para testes (permite alternar chave presente/ausente entre
// casos sem reimportar o módulo). Nunca chamado em produção.
export function _resetStripeForTests(): void {
  cached = null;
}
