// Estado da assinatura do profissional logado. Carregado após o login e usado para decidir
// se a tela de assinatura (SubscribeScreen) trava o uso clínico. REGRA DE OURO: se o billing
// estiver dormente no backend (hasBilling:false) ou a chamada falhar, o app NÃO bloqueia
// (fail-open) — a trava real de escrita continua no backend (requireActiveSubscription).

import { create } from "zustand";
import type { BillingStatus } from "../lib/api";

interface BillingState {
  status: BillingStatus | null;
  loaded: boolean; // já tentou carregar ao menos uma vez nesta sessão
  refresh: () => Promise<BillingStatus | null>;
  reset: () => void;
}

export const useBilling = create<BillingState>((set) => ({
  status: null,
  loaded: false,
  refresh: async () => {
    // import dinâmico p/ evitar ciclo estático (api.ts importa do store de auth).
    const { getBillingStatus } = await import("../lib/api");
    try {
      const status = await getBillingStatus();
      set({ status, loaded: true });
      return status;
    } catch {
      // backend fora do ar / sessão expirada → não travar o app por causa do billing.
      set({ status: null, loaded: true });
      return null;
    }
  },
  reset: () => set({ status: null, loaded: false }),
}));

/** Deve a tela de assinatura travar o uso? Só quando o billing está ligado e inativo. */
export function isSubscriptionBlocking(status: BillingStatus | null): boolean {
  return Boolean(status?.hasBilling && !status.active);
}
