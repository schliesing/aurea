// Banco de distribuições harmônicas por PERFIL (sexo × etnia × formato de rosto) — aditivo, 2026-07.
//
// Estende (NÃO substitui) ethnicity-norms.ts. Enquanto aquele cobre ângulos de perfil e quintos,
// este cobre as métricas FRONTAIS que orientam a harmonização por formato de rosto — as que o
// profissional citou: distância interocular, tamanho dos olhos, largura do nariz, largura/altura
// da boca, projeção/altura do mento e afilamento do contorno mandibular.
//
// PRINCÍPIOS (mantidos do módulo original):
//   • São FAIXAS de referência populacional, condicionadas ao formato — não um ideal único.
//   • NENHUM rosto é armazenado: apenas estatística de forma (média + faixa harmônica).
//   • O formato NÃO é rótulo racial e a etnia é opcional/educativa, nunca inferida.
//   • Valores marcados como CALIBRAÇÃO PROVISÓRIA — a forma final requer coorte real. A estrutura
//     e a interface são definitivas; só os números se refinam.
//
// Fundamento: proporções neoclássicas ancoradas em Farkas (as mesmas do sistema), moduladas pelo
// formato de rosto segundo o consenso morfológico (ex.: rosto quadrado tolera mandíbula mais larga;
// rosto oblongo pede terço inferior relativamente menor; triangular/coração pede reforço de mento).

import type { Etnia, SexoBiologico } from "../types";
import type { FaceShape } from "../engine/geometry/face-shape";

export type MetricaHarmonica =
  | "intercantalRatio"   // distância intercantal interna / largura de um olho (ideal ~1)
  | "olhoLarguraRatio"   // largura do olho / (largura facial / 5) (ideal ~1)
  | "narizLarguraRatio"  // largura alar / distância intercantal interna (ideal ~1)
  | "bocaLarguraRatio"   // largura da boca / largura alar (ideal ~1.5, regra estética clássica)
  | "bocaAlturaRatio"    // altura do vermelhão / largura da boca
  | "mentoProjRatio"     // projeção do mento (relativo ao terço inferior)
  | "mandibulaAfil";     // afilamento mandibular = bigonial/bizigomático (contorno)

export interface FaixaHarmonica {
  media: number;
  min: number;
  max: number;
  /** desvio-padrão aproximado da métrica na população do perfil (para z-score e banda de erro) */
  sigma: number;
}

// Base harmônica NEUTRA (formato oval, sexo neutro) — proporções neoclássicas / Farkas.
// Valores de partida (calibração provisória).
const BASE: Record<MetricaHarmonica, FaixaHarmonica> = {
  intercantalRatio: { media: 1.0, min: 0.9, max: 1.1, sigma: 0.06 },
  olhoLarguraRatio: { media: 1.0, min: 0.92, max: 1.08, sigma: 0.05 },
  narizLarguraRatio: { media: 1.0, min: 0.9, max: 1.12, sigma: 0.07 },
  bocaLarguraRatio: { media: 1.5, min: 1.4, max: 1.618, sigma: 0.08 },
  bocaAlturaRatio: { media: 0.33, min: 0.28, max: 0.38, sigma: 0.04 },
  mentoProjRatio: { media: 1.0, min: 0.92, max: 1.08, sigma: 0.06 },
  mandibulaAfil: { media: 0.82, min: 0.75, max: 0.9, sigma: 0.05 },
};

// Modulação por FORMATO de rosto: desloca média/faixa das métricas que o formato afeta.
// Só as métricas listadas mudam; as demais herdam a BASE. Deltas conservadores e documentados.
type Delta = Partial<Record<MetricaHarmonica, Partial<FaixaHarmonica>>>;
const POR_FORMATO: Record<FaceShape, Delta> = {
  oval: {}, // referência
  redondo: {
    // rosto cheio: afinar percepção → mandíbula um pouco mais definida é harmônica
    mandibulaAfil: { media: 0.80, min: 0.72, max: 0.88 },
    bocaLarguraRatio: { media: 1.5, min: 1.42, max: 1.6 },
  },
  quadrado: {
    // mandíbula naturalmente larga é PARTE do formato — faixa tolera bigonial maior
    mandibulaAfil: { media: 0.9, min: 0.82, max: 0.98, sigma: 0.05 },
    mentoProjRatio: { media: 1.0, min: 0.94, max: 1.06 },
  },
  triangular: {
    // testa larga + mandíbula/mento estreitos → reforço de mento e mandíbula é harmônico
    mandibulaAfil: { media: 0.78, min: 0.72, max: 0.86 },
    mentoProjRatio: { media: 1.05, min: 0.98, max: 1.14, sigma: 0.06 },
  },
  oblongo: {
    // rosto longo: terço inferior relativamente menor; boca e mento equilibram o comprimento
    bocaLarguraRatio: { media: 1.55, min: 1.45, max: 1.62 },
    mentoProjRatio: { media: 0.96, min: 0.9, max: 1.03 },
  },
};

// Ajuste étnico conservador (largura nasal e boca variam de forma consistente). ALARGA faixas —
// nunca estreita — para não rotular variação normal como desvio. Coerente com ethnicity-norms.
const ETNIA_DELTA: Partial<Record<Etnia, Delta>> = {
  african: {
    narizLarguraRatio: { media: 1.1, min: 0.95, max: 1.35, sigma: 0.1 },
    bocaLarguraRatio: { media: 1.55, min: 1.42, max: 1.7, sigma: 0.1 },
  },
  east_asian: {
    narizLarguraRatio: { media: 1.05, min: 0.92, max: 1.3, sigma: 0.09 },
    intercantalRatio: { media: 1.05, min: 0.95, max: 1.18, sigma: 0.07 },
  },
  south_asian: { narizLarguraRatio: { media: 1.03, min: 0.9, max: 1.25, sigma: 0.08 } },
  mena: { narizLarguraRatio: { media: 1.02, min: 0.9, max: 1.2, sigma: 0.08 } },
};

function merge(base: FaixaHarmonica, d?: Partial<FaixaHarmonica>): FaixaHarmonica {
  if (!d) return { ...base };
  return {
    media: d.media ?? base.media,
    min: d.min ?? base.min,
    max: d.max ?? base.max,
    sigma: d.sigma ?? base.sigma,
  };
}

// Dimorfismo leve: masculino tolera mandíbula mais larga e mento mais projetado (harmônico).
const SEXO_DELTA: Partial<Record<SexoBiologico, Delta>> = {
  m: {
    mandibulaAfil: { media: 0.88, min: 0.8, max: 0.96 },
    mentoProjRatio: { media: 1.04, min: 0.96, max: 1.12 },
  },
};

export interface HarmonicProfile {
  sexo: SexoBiologico;
  etnia: Etnia;
  formato: FaceShape;
}

/** Faixa harmônica de UMA métrica para um perfil (sexo × etnia × formato). Composição em ordem:
 *  BASE → formato → sexo → etnia (a etnia por último, sempre ALARGANDO). Ausência de perfil
 *  específico recai na BASE — comportamento sempre definido. */
export function faixaHarmonica(m: MetricaHarmonica, p: HarmonicProfile): FaixaHarmonica {
  let f = merge(BASE[m], POR_FORMATO[p.formato]?.[m]);
  f = merge(f, SEXO_DELTA[p.sexo]?.[m]);
  f = merge(f, ETNIA_DELTA[p.etnia]?.[m]);
  return f;
}

/** Todas as métricas harmônicas de um perfil, de uma vez (para o vetor de alinhamento/realce). */
export function perfilHarmonico(p: HarmonicProfile): Record<MetricaHarmonica, FaixaHarmonica> {
  const chaves = Object.keys(BASE) as MetricaHarmonica[];
  const out = {} as Record<MetricaHarmonica, FaixaHarmonica>;
  for (const k of chaves) out[k] = faixaHarmonica(k, p);
  return out;
}

/** z-score de um valor medido contra a faixa do perfil (0 = na média; ±1 = 1 sigma).
 *  Usado para reportar QUÃO distante da faixa harmônica — por métrica, nunca somado. */
export function zScoreHarmonico(valor: number, m: MetricaHarmonica, p: HarmonicProfile): number {
  const f = faixaHarmonica(m, p);
  return (valor - f.media) / (f.sigma || 1);
}
