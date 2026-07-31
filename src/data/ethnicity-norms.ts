// Faixas de referência (ideais) dos ângulos cefalométricos por SEXO e ETNIA.
// IMPORTANTE (guardrail anti-viés): são FAIXAS de referência populacional, NÃO um
// "ideal único" eurocêntrico. Variam muito entre indivíduos. A etnia é OPCIONAL e
// EDUCATIVA — nunca inferida. Quando não informada, usa-se uma faixa ampla e neutra.
// Fontes: literatura de análise facial/cefalometria (faixas médias adultas).

import type { Etnia, Fonte, SexoBiologico } from "../types";

export type MetricaPerfil =
  | "nasolabial"
  | "nasofrontal"
  | "nasofacial"
  | "mentolabial"
  | "convexidade"
  | "goode"
  | "cervicomental";

type Faixa = readonly [number, number];

// Base por sexo (caucasiano/neutro). Graus, exceto goode (razão).
const BASE: Record<SexoBiologico, Record<MetricaPerfil, Faixa>> = {
  f: {
    nasolabial: [100, 110],
    nasofrontal: [115, 135],
    nasofacial: [30, 40],
    mentolabial: [110, 130],
    convexidade: [165, 175],
    goode: [0.55, 0.6],
    cervicomental: [100, 120],
  },
  m: {
    nasolabial: [90, 100],
    nasofrontal: [115, 135],
    nasofacial: [30, 40],
    mentolabial: [110, 130],
    convexidade: [165, 175],
    goode: [0.55, 0.6],
    cervicomental: [95, 115],
  },
  outro: {
    nasolabial: [95, 110],
    nasofrontal: [115, 137],
    nasofacial: [30, 40],
    mentolabial: [110, 130],
    convexidade: [163, 176],
    goode: [0.52, 0.6],
    cervicomental: [95, 120],
  },
};

// Ajustes conservadores por etnia onde a literatura indica diferença consistente.
// Apenas referência — herdam BASE para o que não está aqui.
const OVERRIDE: Partial<Record<Etnia, Partial<Record<MetricaPerfil, Faixa>>>> = {
  east_asian: { nasolabial: [90, 105], nasofrontal: [130, 140], goode: [0.5, 0.58] },
  african: { nasolabial: [85, 100], nasofrontal: [120, 140], goode: [0.5, 0.58] },
  mena: { nasofrontal: [130, 140] },
  south_asian: { nasolabial: [90, 105] },
};

// Procedência das faixas (médias de tecido mole adultas) — para auditoria (LGPD) e exibição.
const SOURCES: Record<MetricaPerfil, Fonte> = {
  nasolabial: { autor: "Armijo, Brown & Guyuron", ano: 2012 },
  nasofrontal: { autor: "Powell & Humphreys", ano: 1984 },
  nasofacial: { autor: "Powell & Humphreys", ano: 1984 },
  mentolabial: { autor: "Naini", ano: 2011 },
  convexidade: { autor: "Legan & Burstone", ano: 1980 },
  goode: { autor: "Powell & Humphreys; Crumley & Lanser", ano: 1988 },
  cervicomental: { autor: "Ellenbogen; Naini", ano: 1980 },
};

// etnias com dado específico no OVERRIDE; as demais herdam a BASE com ressalva honesta.
const ETNIA_COM_DADO = new Set<Etnia>(["east_asian", "african", "mena", "south_asian"]);

export interface FaixaRef {
  min: number;
  max: number;
  fonte: Fonte;
}

function fonteDe(src: Fonte, sexo: SexoBiologico, etnia: Etnia, temOverride: boolean): Fonte {
  if (temOverride) return { ...src, populacao: `${sexo} · ${etnia}` };
  if (ETNIA_COM_DADO.has(etnia)) return { ...src, populacao: `${sexo}`, nota: `sem ajuste específico para ${etnia}` };
  return { ...src, populacao: `${sexo}`, nota: "referência ampla — sem dado populacional específico" };
}

export function faixaIdeal(m: MetricaPerfil, sexo: SexoBiologico, etnia: Etnia): FaixaRef {
  const ov = OVERRIDE[etnia]?.[m];
  const [min, max] = ov ?? BASE[sexo][m];
  return { min, max, fonte: fonteDe(SOURCES[m], sexo, etnia, !!ov) };
}

// ===== Faixas FRONTAIS por sexo×etnia (quintos) =====
// Só estratificamos onde há dimorfismo/variação real: largura facial e BASE ALAR. Terços
// verticais e simetria seguem NEUTROS (mesma referência p/ todos). O override por etnia
// ALARGA a faixa da base alar (variação normal) — para NÃO rotular um nariz mais largo como
// "fora". Sem rótulos raciais; faixas de tecido mole (Farkas), não craniometria.
export type MetricaFrontal = "fifths" | "alar";

interface FaixaDupla {
  ideal: Faixa;
  atencao: Faixa;
}

const BASE_FRONTAL: Record<SexoBiologico, Record<MetricaFrontal, FaixaDupla>> = {
  f: { fifths: { ideal: [0.95, 1.05], atencao: [0.85, 1.15] }, alar: { ideal: [0.9, 1.1], atencao: [0.8, 1.22] } },
  m: { fifths: { ideal: [0.95, 1.08], atencao: [0.85, 1.18] }, alar: { ideal: [0.92, 1.15], atencao: [0.82, 1.28] } },
  outro: { fifths: { ideal: [0.93, 1.07], atencao: [0.83, 1.17] }, alar: { ideal: [0.9, 1.15], atencao: [0.8, 1.28] } },
};

const OVERRIDE_FRONTAL: Partial<Record<Etnia, Partial<Record<MetricaFrontal, FaixaDupla>>>> = {
  african: { alar: { ideal: [0.95, 1.35], atencao: [0.85, 1.55] } },
  east_asian: { alar: { ideal: [0.95, 1.3], atencao: [0.85, 1.5] } },
  south_asian: { alar: { ideal: [0.92, 1.25], atencao: [0.82, 1.45] } },
};

const SOURCES_FRONTAL: Record<MetricaFrontal, Fonte> = {
  fifths: { autor: "Farkas (cânone neoclássico)", ano: 1985 },
  alar: { autor: "Farkas (cânone neoclássico)", ano: 1985 },
};

export interface FaixaFrontal {
  idealMin: number;
  idealMax: number;
  atencaoMin: number;
  atencaoMax: number;
  fonte: Fonte;
}

export function faixaFrontal(m: MetricaFrontal, sexo: SexoBiologico, etnia: Etnia): FaixaFrontal {
  const ov = OVERRIDE_FRONTAL[etnia]?.[m];
  const f = ov ?? BASE_FRONTAL[sexo][m];
  return {
    idealMin: f.ideal[0],
    idealMax: f.ideal[1],
    atencaoMin: f.atencao[0],
    atencaoMax: f.atencao[1],
    fonte: fonteDe(SOURCES_FRONTAL[m], sexo, etnia, !!ov),
  };
}
