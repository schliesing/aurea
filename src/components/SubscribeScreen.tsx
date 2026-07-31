// Portão de assinatura. O checkout é hospedado pelo Asaas (cartão, Pix ou boleto); o cartão
// nunca passa pelo nosso servidor. No retorno, o App relê o status e abre quando o webhook ativa.

import { useEffect, useState } from "react";
import { startCheckout, getBillingPlan, type BillingPlan } from "../lib/api";
import { useAuth } from "../store/auth";
import { useBilling } from "../store/billing";

const INTERVALO_PT: Record<string, string> = { day: "dia", week: "semana", month: "mês", year: "ano" };

/** "R$ 597,00/mês · 7 dias grátis" a partir do plano do backend. */
function formatarPlano(plan: BillingPlan, cycle: "monthly" | "annual"): string {
  const amount = cycle === "annual" ? (plan.annualAmount ?? plan.amount * 9) : plan.amount;
  const interval = cycle === "annual" ? (plan.annualInterval ?? "year") : plan.interval;
  const valor = new Intl.NumberFormat("pt-BR", { style: "currency", currency: plan.currency || "BRL" }).format(amount);
  const periodo = interval ? `/${INTERVALO_PT[interval] ?? interval}` : "";
  const trial = cycle === "monthly" && plan.trialDays ? ` · ${plan.trialDays} dias grátis` : "";
  return `${valor}${periodo}${trial}`;
}

interface SubscribeScreenProps {
  /** Aviso vindo do retorno do checkout: cancelou ou está processando o pagamento. */
  notice?: "cancelada" | "processando" | null;
}

const BENEFICIOS = [
  "Análise facial região por região com faixas de referência por sexo e etnia",
  "Editor de harmonização com pontos de aplicação clinicamente reais",
  "Laudos com a marca da sua clínica e histórico por paciente",
  "Dados de paciente criptografados, com trilha de auditoria e retenção limitada",
];

export function SubscribeScreen({ notice }: SubscribeScreenProps) {
  const prof = useAuth((s) => s.prof);
  const logout = useAuth((s) => s.logout);
  const refresh = useBilling((s) => s.refresh);
  const [busy, setBusy] = useState(false);
  const [cycle, setCycle] = useState<"monthly" | "annual">("annual");
  const [checando, setChecando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [plano, setPlano] = useState<BillingPlan | null>(null);

  // busca o valor do plano p/ mostrar no portão (best-effort — não bloqueia se falhar)
  useEffect(() => {
    let vivo = true;
    void getBillingPlan()
      .then((r) => vivo && setPlano(r.plan))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, []);

  const assinar = async () => {
    if (busy) return;
    setErro(null);
    setBusy(true);
    try {
      const { url } = await startCheckout(cycle);
      window.location.href = url; // redireciona para a página hospedada do Asaas
    } catch (err) {
      setErro(err instanceof Error ? err.message : "não foi possível iniciar o pagamento");
      setBusy(false);
    }
  };

  const jaAssinei = async () => {
    setChecando(true);
    setErro(null);
    try {
      await refresh(); // se ficou ativa, o App tira este portão automaticamente
    } finally {
      setChecando(false);
    }
  };

  return (
    <div className="login-wrap">
      <div className="subscribe-card">
        <div className="login-brand">
          <div className="rail-logo" aria-hidden />
          <div>
            <strong>Áurea</strong>
            <span>Assine para liberar o uso clínico</span>
          </div>
        </div>

        {notice === "processando" && (
          <p className="subscribe-notice ok" role="status">
            Pagamento recebido — ativando seu acesso. Isso leva alguns segundos…
          </p>
        )}
        {notice === "cancelada" && (
          <p className="subscribe-notice" role="status">
            Checkout cancelado. Quando quiser, é só assinar para começar.
          </p>
        )}

        <p className="subscribe-lead">
          {prof?.nome ? `Olá, ${prof.nome}. ` : ""}Sua conta está pronta. Ative a assinatura para
          usar a análise e a harmonização com seus pacientes.
        </p>

        {plano && (
          <div className="subscribe-price">
            <div className="subscribe-cycle" role="group" aria-label="Periodicidade">
              <button type="button" className={cycle === "monthly" ? "selected" : ""} onClick={() => setCycle("monthly")}>
                Mensal
              </button>
              <button type="button" className={cycle === "annual" ? "selected" : ""} onClick={() => setCycle("annual")}>
                Anual · economize 25%
              </button>
            </div>
            <strong>{formatarPlano(plano, cycle)}</strong>
            <span>{cycle === "annual" ? "cobrança única a cada 12 meses" : "cancele quando quiser"}</span>
          </div>
        )}

        <ul className="subscribe-benefits">
          {BENEFICIOS.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>

        {erro && <p className="login-erro" role="alert">{erro}</p>}

        <button className="login-btn" onClick={assinar} disabled={busy}>
          {busy ? "Abrindo pagamento…" : "Assinar agora"}
        </button>

        <div className="subscribe-actions">
          <button type="button" className="login-link" onClick={jaAssinei} disabled={checando}>
            {checando ? "Verificando…" : "Já assinei — atualizar"}
          </button>
          <button type="button" className="login-link muted" onClick={logout}>
            Sair
          </button>
        </div>

        <p className="login-foot">
          Pagamento processado com segurança pelo Asaas, com cartão, Pix ou boleto. Você pode
          solicitar o cancelamento pelo suporte.
        </p>
      </div>
    </div>
  );
}
