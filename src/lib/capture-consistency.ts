// Consistência entre 2-3 capturas REAIS da mesma vista/pessoa (Fase 1 da auditoria:
// "permitir 2-3 capturas e mostrar consistência; escolher a melhor ou média robusta").
//
// Diferente de tests/repeatability.study.test.ts (que perturba UMA fixture para medir a
// sensibilidade teórica do motor), aqui comparamos MÉTRICAS JÁ CALCULADAS de fotos distintas
// do MESMO paciente. Se a mesma medida muda muito entre repetições, ela não é acionável —
// o profissional deve repetir a captura ou desconfiar do número.
//
// Motor puro (sem DOM) — testável em Node. Conservador: na dúvida, rebaixa a confiança.

import type { FacialMetrics } from "../types";

export type ConsistencyLevel = "consistente" | "moderada" | "instavel";

export interface MetricConsistency {
  key: string;
  label: string;
  unit: string;
  /** valor da métrica em cada captura, na ordem de entrada. */
  valores: number[];
  media: number;
  /** média robusta sugerida (mediana) — resistente a uma captura ruim isolada. */
  mediana: number;
  /** desvio-padrão amostral (n-1). */
  desvio: number;
  /** max - min entre as capturas (na unidade da métrica). */
  amplitude: number;
  /** coeficiente de variação (%); null para métricas cuja média natural é ~0 (assimetrias),
   *  onde o CV explode e engana — nesses casos a decisão usa a amplitude absoluta. */
  cvPct: number | null;
  nivel: ConsistencyLevel;
}

export interface CaptureConsistency {
  nCapturas: number;
  metricas: MetricConsistency[];
  /** pior nível entre as métricas-chave presentes. */
  nivelGeral: ConsistencyLevel;
  /** índice da captura mais representativa (mais central) — escolha automática da "melhor".
   *  -1 quando há menos de 2 capturas. */
  indiceRepresentativa: number;
  /** true quando alguma métrica-chave ficou instável — orienta refazer a foto. */
  recomendaRepetir: boolean;
  resumo: string;
}

type MetricKind = "proporcao" | "deslocamento";

interface KeyMetricDef {
  key: string;
  label: string;
  unit: string;
  /** "proporcao": adimensional, esperado ~1 → julgada por CV%.
   *  "deslocamento": mm ou pontos-%, esperado ~0 → julgada por AMPLITUDE absoluta. */
  kind: MetricKind;
  extract: (m: FacialMetrics) => number | undefined;
  /** limiar para "moderada" (CV% se proporção; amplitude na unidade se deslocamento). */
  moderada: number;
  /** limiar para "instavel". */
  instavel: number;
}

// Faixas PROVISÓRIAS (como o resto do produto declara). Números defensáveis: uma razão que
// varia >12% ou uma assimetria que oscila >2-3 pontos entre fotos não é clinicamente acionável.
const KEY_METRICS: readonly KeyMetricDef[] = [
  { key: "razaoTercos", label: "Razão dos terços", unit: "", kind: "proporcao",
    extract: (m) => m.tercos.ratio2, moderada: 6, instavel: 12 },
  { key: "quintoRatio", label: "Proporção dos quintos", unit: "", kind: "proporcao",
    extract: (m) => m.quintos.ratioFifth, moderada: 6, instavel: 12 },
  { key: "ratioAlar", label: "Razão alar", unit: "", kind: "proporcao",
    extract: (m) => m.quintos.ratioAlar, moderada: 6, instavel: 12 },
  { key: "simetriaH", label: "Assimetria horizontal", unit: "%", kind: "deslocamento",
    extract: (m) => m.simetria.globalPct, moderada: 1.5, instavel: 3 },
  { key: "simetriaComb", label: "Assimetria combinada", unit: "%", kind: "deslocamento",
    extract: (m) => m.simetria.combinedPct, moderada: 1.5, instavel: 3 },
  { key: "desvioMentoMm", label: "Desvio do mento", unit: "mm", kind: "deslocamento",
    extract: (m) => m.simetria.desvioMentoMm, moderada: 1, instavel: 2 },
] as const;

function mean(vals: number[]): number {
  return vals.reduce((s, v) => s + v, 0) / vals.length;
}

function median(vals: number[]): number {
  const s = [...vals].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** desvio-padrão AMOSTRAL (n-1); 0 para n<2. */
function sampleStd(vals: number[], m: number): number {
  if (vals.length < 2) return 0;
  const varr = vals.reduce((s, v) => s + (v - m) ** 2, 0) / (vals.length - 1);
  return Math.sqrt(varr);
}

const WORSE: Record<ConsistencyLevel, number> = { consistente: 0, moderada: 1, instavel: 2 };
const LEVELS: ConsistencyLevel[] = ["consistente", "moderada", "instavel"];

function classify(def: KeyMetricDef, cvPct: number | null, amplitude: number): ConsistencyLevel {
  if (def.kind === "deslocamento") {
    if (amplitude >= def.instavel) return "instavel";
    if (amplitude >= def.moderada) return "moderada";
    return "consistente";
  }
  const cv = cvPct ?? 0;
  if (cv >= def.instavel) return "instavel";
  if (cv >= def.moderada) return "moderada";
  return "consistente";
}

/**
 * Avalia a consistência entre N capturas (idealmente 2-3) da mesma vista frontal.
 * Cada item é o FacialMetrics já calculado de uma foto distinta do mesmo paciente.
 */
export function assessConsistency(captures: FacialMetrics[]): CaptureConsistency {
  const n = captures.length;
  if (n < 2) {
    return {
      nCapturas: n,
      metricas: [],
      nivelGeral: "consistente",
      indiceRepresentativa: n === 1 ? 0 : -1,
      recomendaRepetir: false,
      resumo:
        n === 0
          ? "Nenhuma captura para comparar."
          : "Apenas 1 captura — repita 2 a 3 vezes para estimar a consistência.",
    };
  }

  const metricas: MetricConsistency[] = [];
  for (const def of KEY_METRICS) {
    const valores = captures.map((c) => def.extract(c));
    // exige o valor presente e finito em TODAS as capturas — senão a métrica não é comparável
    if (valores.some((v) => v == null || !Number.isFinite(v))) continue;
    const vals = valores as number[];
    const media = mean(vals);
    const desvio = sampleStd(vals, media);
    const amplitude = Math.max(...vals) - Math.min(...vals);
    const cvPct =
      def.kind === "proporcao" && Math.abs(media) > 1e-9 ? (desvio / Math.abs(media)) * 100 : null;
    metricas.push({
      key: def.key,
      label: def.label,
      unit: def.unit,
      valores: vals,
      media,
      mediana: median(vals),
      desvio,
      amplitude,
      cvPct,
      nivel: classify(def, cvPct, amplitude),
    });
  }

  const nivelGeral = metricas.reduce<ConsistencyLevel>(
    (worst, m) => (WORSE[m.nivel] > WORSE[worst] ? m.nivel : worst),
    "consistente",
  );

  // captura representativa = a mais próxima da mediana de cada métrica (distância normalizada
  // pela amplitude, para que nenhuma métrica de escala grande domine). Robusta a 1 outlier.
  let indiceRepresentativa = 0;
  let melhorScore = Infinity;
  for (let i = 0; i < n; i++) {
    let score = 0;
    for (const m of metricas) {
      const escala = m.amplitude > 1e-9 ? m.amplitude : 1;
      score += Math.abs(m.valores[i] - m.mediana) / escala;
    }
    if (score < melhorScore) {
      melhorScore = score;
      indiceRepresentativa = i;
    }
  }

  const instaveis = metricas.filter((m) => m.nivel === "instavel").map((m) => m.label);
  const recomendaRepetir = instaveis.length > 0;
  const nivelTxt =
    nivelGeral === "consistente" ? "boa" : nivelGeral === "moderada" ? "moderada" : "baixa";
  const resumo = recomendaRepetir
    ? `${n} capturas · consistência ${nivelTxt} · repita/desconfie: ${instaveis.join(", ")}.`
    : `${n} capturas · consistência ${nivelTxt} · captura ${indiceRepresentativa + 1} é a mais representativa.`;

  return { nCapturas: n, metricas, nivelGeral, indiceRepresentativa, recomendaRepetir, resumo };
}

export const CONSISTENCY_LEVELS = LEVELS;
