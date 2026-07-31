// MODO 1 — Vetor de ALINHAMENTO (harmonização). Aditivo, opt-in por modo. 2026-07.
//
// Dado o rosto do paciente (métricas harmônicas medidas) + perfil (sexo × etnia × formato),
// computa o ALVO como o PRÓPRIO rosto com cada métrica em desvio movida até a borda MAIS PRÓXIMA
// da faixa harmônica do seu perfil. Isto preserva identidade: uma métrica já dentro da faixa não
// é tocada, e as fora são movidas o MÍNIMO necessário — nunca até uma "média ideal" alheia.
//
// Saída = lista de correções POR MÉTRICA/REGIÃO (CorrecaoMetrica[]), NUNCA um escore único
// (guardrail anti-beauty-score preservado). Cada correção traz direção, magnitude relativa,
// z-score de partida e a região anatômica — insumo para o preview antes→depois e para o mapa
// de procedimentos, que aplica os tetos de dose já existentes (este módulo não prescreve dose).

import type { Etnia, SexoBiologico } from "../../types";
import type { FaceShape } from "../geometry/face-shape";
import {
  faixaHarmonica, zScoreHarmonico,
  type MetricaHarmonica, type HarmonicProfile,
} from "../../data/harmonic-norms";

export type ModoOperacao = "harmonizacao" | "realce";

/** Região anatômica associada a cada métrica harmônica (para agrupar o preview e o plano). */
export const METRICA_REGIAO: Record<MetricaHarmonica, string> = {
  intercantalRatio: "periorbital",
  olhoLarguraRatio: "periorbital",
  narizLarguraRatio: "nasal-dorso",
  bocaLarguraRatio: "labios",
  bocaAlturaRatio: "labios",
  mentoProjRatio: "mento",
  mandibulaAfil: "mandibula",
};

export interface CorrecaoMetrica {
  metrica: MetricaHarmonica;
  regiao: string;
  valorAtual: number;
  alvo: number;          // valor-alvo (borda da faixa no Modo 1)
  delta: number;         // alvo - valorAtual (assinado)
  deltaRelativo: number; // delta / valorAtual
  zAntes: number;        // z-score de partida (quão fora)
  dentroDaFaixa: boolean;// true se já estava harmônico (delta 0)
  direcao: "aumentar" | "reduzir" | "manter";
}

export interface PlanoAlinhamento {
  modo: ModoOperacao;
  perfil: HarmonicProfile;
  correcoes: CorrecaoMetrica[];
  /** nº de métricas que precisaram de correção (fora da faixa). NÃO é um escore de beleza. */
  metricasForaDaFaixa: number;
}

/** Move o valor à borda MAIS PRÓXIMA da faixa [min,max]. Dentro da faixa → o próprio valor. */
function bordaMaisProxima(valor: number, min: number, max: number): number {
  if (valor < min) return min;
  if (valor > max) return max;
  return valor;
}

/**
 * Modo 1 (harmonização): alvo = próprio rosto, cada métrica levada à faixa harmônica do perfil.
 * `medidas` = valores medidos das métricas harmônicas (ver harmonic-norms.MetricaHarmonica).
 * Métricas ausentes em `medidas` são ignoradas (não inventa medida).
 */
export function planoHarmonizacao(
  medidas: Partial<Record<MetricaHarmonica, number>>,
  sexo: SexoBiologico,
  etnia: Etnia,
  formato: FaceShape,
): PlanoAlinhamento {
  const perfil: HarmonicProfile = { sexo, etnia, formato };
  const correcoes: CorrecaoMetrica[] = [];
  let fora = 0;

  for (const [mRaw, valor] of Object.entries(medidas)) {
    if (valor === undefined || !Number.isFinite(valor)) continue;
    const m = mRaw as MetricaHarmonica;
    const faixa = faixaHarmonica(m, perfil);
    const alvo = bordaMaisProxima(valor, faixa.min, faixa.max);
    const delta = alvo - valor;
    const dentro = Math.abs(delta) < 1e-9;
    if (!dentro) fora++;
    correcoes.push({
      metrica: m,
      regiao: METRICA_REGIAO[m],
      valorAtual: valor,
      alvo,
      delta,
      deltaRelativo: delta / (valor || 1),
      zAntes: zScoreHarmonico(valor, m, perfil),
      dentroDaFaixa: dentro,
      direcao: dentro ? "manter" : delta > 0 ? "aumentar" : "reduzir",
    });
  }

  return { modo: "harmonizacao", perfil, correcoes, metricasForaDaFaixa: fora };
}
