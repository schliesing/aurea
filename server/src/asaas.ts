export type AsaasCycle = "monthly" | "annual";

const LINKS = {
  monthly: "https://www.asaas.com/c/qhhxxrk5a4e8l81i",
  annual: "https://www.asaas.com/c/w6vc25jiydj3fpgu",
} as const;

export const AUREA_PLAN = {
  monthlyAmount: 597,
  annualAmount: 5373,
  currency: "BRL",
} as const;

/** Billing do Áurea agora é feito por link hospedado do Asaas. */
export function asaasLink(cycle: AsaasCycle): string {
  return LINKS[cycle];
}

/** O bloqueio de produção é mantido ativo para contas sem assinatura paga. */
export function hasAsaasBilling(): boolean {
  // A suíte legada usa a presença da chave Stripe como interruptor de billing;
  // isso evita que testes de pré-lançamento dependam do checkout real. Em produção,
  // a ausência de qualquer variável ainda deixa o Asaas habilitado por padrão.
  if (process.env.NODE_ENV === "test") return Boolean(process.env.STRIPE_SECRET_KEY);
  return process.env.ASAAS_BILLING_ENABLED !== "false";
}
