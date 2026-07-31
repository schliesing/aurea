// Achados prioritários (Fase 2 — "modo essencial"): a partir do relatório automático já existente
// (montarAnaliseAutomatica), seleciona os poucos achados que MERECEM a atenção do profissional
// primeiro — os que estão "fora" ou em "atenção" — com a próxima ação sugerida.
//
// ⛔ GUARDRAIL (mesmo do autoanalise): isto NÃO é um escore/nota de "beleza". Não soma nada. A
// ordenação é factual — "fora" antes de "atenção", e dentro de cada grupo preserva a ordem
// anatômica em que o relatório já vem. É seleção + apresentação, não pontuação.

import type { AnaliseAutomatica, RegiaoAnatomica } from "../engine/suggest/autoanalise";
import type { CaptureConsistency } from "./capture-consistency";

export type FindingStatus = "fora" | "atencao";

export interface PriorityFinding {
  regiao: RegiaoAnatomica;
  regiaoLabel: string;
  metrica: string;
  valorTexto: string | null;
  faixaTexto: string;
  status: FindingStatus;
  leitura: string;
  /** próxima ação sugerida (não é prescrição — é orientação de fluxo). */
  acao: string;
}

export interface PrioritySummary {
  /** no máximo `limite`, "fora" antes de "atenção", ordem anatômica dentro de cada grupo. */
  achados: PriorityFinding[];
  /** quantos achados relevantes (fora+atenção) existem no total — pode ser > achados.length. */
  totalRelevantes: number;
  /** contagem factual das faixas (repassada do relatório) — nunca um escore. */
  resumo: AnaliseAutomatica["resumoFaixas"];
  /** true quando a consistência entre capturas está baixa: a orientação vira "repetir captura". */
  capturaInstavel: boolean;
}

const ACAO_PADRAO: Record<FindingStatus, string> = {
  fora: "Avaliar na consulta; considerar simular a harmonização.",
  atencao: "Observar e confirmar na avaliação presencial.",
};

// severidade factual (fora antes de atenção). NÃO é magnitude nem nota — é o mesmo status que o
// produto já mostra em cada métrica, só usado para ordenar quem aparece primeiro.
const PESO: Record<FindingStatus, number> = { fora: 0, atencao: 1 };

/**
 * Seleciona os achados prioritários do relatório automático. Puro e testável (sem DOM/store).
 * @param analise resultado de montarAnaliseAutomatica.
 * @param opts.limite máximo de achados retornados (default 5).
 * @param opts.consistencia consistência entre capturas (Fase 1); se instável, a ação vira "repetir".
 */
export function prioritizeFindings(
  analise: AnaliseAutomatica,
  opts: { limite?: number; consistencia?: CaptureConsistency } = {},
): PrioritySummary {
  const limite = opts.limite ?? 5;
  const capturaInstavel = opts.consistencia?.recomendaRepetir === true;

  const relevantes: Array<PriorityFinding & { _peso: number; _ordem: number }> = [];
  let ordem = 0;
  for (const sec of analise.regioes) {
    for (const it of sec.itens) {
      ordem += 1;
      if (it.requerPerfil) continue;
      if (it.status === "dentro") continue; // só fora/atenção são "achados"
      const status: FindingStatus = it.status;
      const acao = capturaInstavel
        ? "Repita a captura: as medidas variaram entre as fotos."
        : ACAO_PADRAO[status];
      relevantes.push({
        regiao: sec.regiao,
        regiaoLabel: sec.label,
        metrica: it.metrica,
        valorTexto: it.valorTexto,
        faixaTexto: it.faixaTexto,
        status,
        leitura: it.leitura,
        acao,
        _peso: PESO[status],
        _ordem: ordem,
      });
    }
  }

  // ordena por severidade factual (fora<atenção) e, empatando, pela ordem anatômica original.
  // Estável e determinístico — sem nenhum escore agregado.
  relevantes.sort((a, b) => a._peso - b._peso || a._ordem - b._ordem);

  const achados = relevantes.slice(0, limite).map(({ _peso, _ordem, ...f }) => f);
  return {
    achados,
    totalRelevantes: relevantes.length,
    resumo: analise.resumoFaixas,
    capturaInstavel,
  };
}
