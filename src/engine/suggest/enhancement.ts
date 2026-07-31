// MODO 2 — Vetor de REALCE (além do padrão). Aditivo, opt-in por modo. 2026-07.
//
// Estende o Modo 1 (harmonização) permitindo mover a métrica ALÉM da faixa harmônica, na direção
// de realce, com um CONTROLE CONTÍNUO de intensidade — o "exagero" clínico solicitado (lábios mais
// cheios, mento mais projetado, contorno mais definido), a pedido do paciente e sob decisão do
// profissional. Fundamento: conceito de vetor de atratividade morfométrico (mover a forma na
// direção associada a maior atratividade). RESSALVA registrada no próprio código: essa direção
// herda o viés dos dados que a definem; por isso é opt-in, por métrica, e sempre limitada.
//
// SALVAGUARDAS (todas mantidas):
//   • Sempre POR MÉTRICA/REGIÃO — nunca um escore único de beleza.
//   • Intensidade 0 ⇒ coincide EXATAMENTE com o Modo 1 na borda harmônica (continuidade).
//   • Cada métrica tem um TETO DE PLAUSIBILIDADE (limiteRealce) — o realce nunca ultrapassa um
//     múltiplo do sigma da faixa, para não gerar resultado não-natural ("uncanny"). O plano de
//     procedimentos/dose (clamps.ts, DOSE_CAP) continua sendo a barreira física final.

import type { Etnia, SexoBiologico } from "../../types";
import type { FaceShape } from "../geometry/face-shape";
import {
  faixaHarmonica, zScoreHarmonico,
  type MetricaHarmonica, type HarmonicProfile,
} from "../../data/harmonic-norms";
import {
  METRICA_REGIAO, type CorrecaoMetrica, type PlanoAlinhamento,
} from "./alignment";

/** Direção de realce por métrica: +1 = realçar aumentando, -1 = realçar reduzindo, 0 = sem direção
 *  de realce consensual (só harmoniza). Ex.: boca mais larga/cheia e mento mais projetado realçam;
 *  nariz mais largo NÃO é realce (a direção estética é afinar, já coberta pela harmonização). */
const DIRECAO_REALCE: Record<MetricaHarmonica, -1 | 0 | 1> = {
  intercantalRatio: 0,   // distância dos olhos: harmonizar, não exagerar
  olhoLarguraRatio: 1,   // olhos maiores realçam
  narizLarguraRatio: -1, // afinar realça (dentro do plausível)
  bocaLarguraRatio: 1,   // boca mais definida
  bocaAlturaRatio: 1,    // vermelhão mais cheio
  mentoProjRatio: 1,     // mento mais projetado (dentro do plausível)
  mandibulaAfil: 0,      // contorno: harmonizar ao formato, não exagerar por padrão
};

/** Teto de realce, em MÚLTIPLOS de sigma além da borda da faixa. Conservador e por métrica.
 *  Além disto o resultado tende ao não-natural — o realce satura aqui. */
const TETO_SIGMA: Record<MetricaHarmonica, number> = {
  intercantalRatio: 0,
  olhoLarguraRatio: 1.2,
  narizLarguraRatio: 1.0,
  bocaLarguraRatio: 1.5,
  bocaAlturaRatio: 1.5,
  mentoProjRatio: 1.5,
  mandibulaAfil: 0,
};

export interface CorrecaoRealce extends CorrecaoMetrica {
  /** intensidade efetiva de realce aplicada a esta métrica (0..1) */
  intensidadeRealce: number;
  /** teto de plausibilidade usado (valor absoluto da métrica) */
  tetoPlausibilidade: number;
  /** true se o realce saturou no teto (não foi possível ir além sem risco de não-natural) */
  saturou: boolean;
}

export interface PlanoRealce extends Omit<PlanoAlinhamento, "modo" | "correcoes"> {
  modo: "realce";
  intensidade: number; // 0..1 global escolhida pelo profissional
  correcoes: CorrecaoRealce[];
}

function bordaMaisProxima(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Modo 2 (realce): parte do alvo harmônico (borda da faixa) e avança ALÉM dele na direção de
 * realce, proporcional a `intensidade` (0..1) e limitado pelo teto de plausibilidade por métrica.
 * `intensidade = 0` reproduz EXATAMENTE o Modo 1 (alvo na borda). Métricas sem direção de realce
 * (DIRECAO_REALCE = 0) comportam-se como no Modo 1 independentemente da intensidade.
 */
export function planoRealce(
  medidas: Partial<Record<MetricaHarmonica, number>>,
  sexo: SexoBiologico,
  etnia: Etnia,
  formato: FaceShape,
  intensidade: number,
): PlanoRealce {
  const perfil: HarmonicProfile = { sexo, etnia, formato };
  const intens = Math.max(0, Math.min(1, intensidade));
  const correcoes: CorrecaoRealce[] = [];
  let fora = 0;

  for (const [mRaw, valor] of Object.entries(medidas)) {
    if (valor === undefined || !Number.isFinite(valor)) continue;
    const m = mRaw as MetricaHarmonica;
    const faixa = faixaHarmonica(m, perfil);
    const dir = DIRECAO_REALCE[m];

    // 1) ponto de partida = alvo harmônico do Modo 1 (borda mais próxima)
    const alvoHarmonico = bordaMaisProxima(valor, faixa.min, faixa.max);

    // 2) teto de plausibilidade na direção de realce
    const teto = dir > 0
      ? faixa.max + TETO_SIGMA[m] * faixa.sigma
      : dir < 0
        ? faixa.min - TETO_SIGMA[m] * faixa.sigma
        : alvoHarmonico;

    // 3) alvo de realce = interpola do alvo HARMÔNICO (Modo 1) até o teto, por intensidade.
    //    intens=0 ⇒ alvo = alvoHarmonico (coincide EXATAMENTE com o Modo 1). Só métricas com
    //    direção de realce avançam; as sem direção (dir=0) ficam no alvo harmônico.
    let alvo = alvoHarmonico;
    if (dir !== 0) {
      alvo = alvoHarmonico + (teto - alvoHarmonico) * intens;
      // nunca cruza o teto na direção de realce
      alvo = dir > 0 ? Math.min(alvo, teto) : Math.max(alvo, teto);
    }

    const delta = alvo - valor;
    const dentro = Math.abs(delta) < 1e-9;
    if (!dentro) fora++;
    const saturou = dir !== 0 && Math.abs(alvo - teto) < 1e-9 && intens >= 1;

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
      intensidadeRealce: dir === 0 ? 0 : intens,
      tetoPlausibilidade: teto,
      saturou,
    });
  }

  return { modo: "realce", perfil, intensidade: intens, correcoes, metricasForaDaFaixa: fora };
}
