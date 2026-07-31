// Análise automática — contraparte AUTOMÁTICA do editor manual. A partir das MÉTRICAS já
// calculadas (terços/quintos/simetria + ângulos de perfil) monta um relatório REGIÃO POR
// REGIÃO anatômica: como está / faixa de referência / leitura, mais as hipóteses de
// procedimento daquela região (reaproveitando `hypothesesFromMetrics`).
//
// ⛔ GUARDRAIL (anti beauty-score): NADA aqui é somado num escore/nota/índice de "beleza"
// ou "harmonia". Tudo é POR MÉTRICA e POR REGIÃO. O único agregado permitido é `resumoFaixas`
// — uma CONTAGEM factual (N dentro / M atenção / K fora), nunca uma pontuação. Referência é
// sempre FAIXA por população (sexo/etnia), nunca "ideal absoluto".

import type { AngulosPerfilResult, FacialMetrics, MetricStatus } from "../../types";
import { PROC_BY_ID } from "../../data/procedure-catalog";
import type { RegiaoId } from "../../data/landmarks-regioes";
import { hypothesesFromMetrics, type Hypothesis } from "./engine";

/** Regiões anatômicas do relatório, na ORDEM pedida pelo dono do produto. */
export type RegiaoAnatomica =
  | "testa"
  | "periorbital"
  | "nariz"
  | "malar"
  | "mandibula"
  | "mento"
  | "simetria";

export const ORDEM_REGIOES: RegiaoAnatomica[] = [
  "testa",
  "periorbital",
  "nariz",
  "malar",
  "mandibula",
  "mento",
  "simetria",
];

const LABEL_REGIAO: Record<RegiaoAnatomica, string> = {
  testa: "Testa",
  periorbital: "Periorbital (olhos / olheira)",
  nariz: "Nariz",
  malar: "Malar (maçãs)",
  mandibula: "Mandíbula",
  mento: "Mento",
  simetria: "Simetria (global)",
};

/** Mapeia a região do CATÁLOGO (RegiaoId) para a região ANATÔMICA do relatório. Total: cobre
 *  todos os RegiaoId, então nenhuma sugestão é perdida na atribuição por região. */
export const REGIAO_CATALOGO_PARA_ANATOMICA: Record<RegiaoId, Exclude<RegiaoAnatomica, "simetria">> = {
  testa: "testa",
  glabela: "testa",
  temporas: "periorbital",
  periorbital: "periorbital",
  "nasal-dorso": "nariz",
  "nasal-ponta": "nariz",
  nasolabial: "malar",
  malar: "malar",
  mandibula: "mandibula",
  masseter: "mandibula",
  mento: "mento",
  labios: "mento",
};

/** Status do relatório. "dentro" = dentro da faixa de referência (verde), espelha o "ideal"
 *  do engine mas com a linguagem correta do produto (nunca "ideal absoluto"). */
export type StatusFaixa = "dentro" | "atencao" | "fora";

function normStatus(s: MetricStatus): StatusFaixa {
  return s === "ideal" ? "dentro" : s;
}

export interface ItemMetrica {
  /** nome legível da métrica (ex.: "Terço superior / médio"). */
  metrica: string;
  /** valor atual formatado (ex.: "1.09"); null quando depende de marcação ausente. */
  valorTexto: string | null;
  /** faixa de referência formatada (ex.: "0.90–1.11"). */
  faixaTexto: string;
  status: StatusFaixa;
  /** frase curta de leitura (ex.: "Terço inferior acima da faixa de referência"). */
  leitura: string;
  /** true quando o item depende de marcação de perfil ainda não feita. */
  requerPerfil?: boolean;
}

export interface SecaoRegiao {
  regiao: RegiaoAnatomica;
  label: string;
  itens: ItemMetrica[];
  /** hipóteses de procedimento cujo procedimento pertence a esta região. Vazio se nenhuma. */
  sugestoes: Hypothesis[];
}

/** Contagem factual (NÃO um escore) das métricas efetivamente avaliadas. */
export interface ResumoFaixas {
  dentro: number;
  atencao: number;
  fora: number;
  /** total = dentro + atencao + fora (métricas com valor; itens "requer perfil" não contam). */
  total: number;
}

export interface AnaliseAutomatica {
  regioes: SecaoRegiao[];
  /** hipóteses deduplicadas por procedimento (todas as regiões), ordenadas por prioridade. */
  planoSugerido: Hypothesis[];
  resumoFaixas: ResumoFaixas;
}

// ---- formatação ----

function fmtRatio(r: number): string {
  return Number.isFinite(r) ? r.toFixed(2) : "—";
}
function fmtFaixa(min: number, max: number): string {
  return `${min.toFixed(2)}–${max.toFixed(2)}`;
}
function fmtGrau(v: number): string {
  return Number.isFinite(v) ? `${v.toFixed(0)}°` : "—";
}
function fmtFaixaGrau(min: number, max: number, unidade: "°" | ""): string {
  return unidade === "" ? `${min.toFixed(2)}–${max.toFixed(2)}` : `${min.toFixed(0)}–${max.toFixed(0)}°`;
}
/** Leitura curta e direcional: "X dentro/acima/abaixo da faixa de referência". Linguagem do
 *  produto — nunca "defeito"/"ideal"/"nota". */
function leituraDir(nomeCurto: string, status: StatusFaixa, acima: boolean): string {
  if (status === "dentro") return `${nomeCurto} dentro da faixa de referência.`;
  return `${nomeCurto} ${acima ? "acima da" : "abaixo da"} faixa de referência.`;
}

// ---- construção dos itens por métrica ----

/** Itens frontais derivados de `FacialMetrics` (terços/quintos), distribuídos por região. */
function itensFrontais(m: FacialMetrics | null): Partial<Record<RegiaoAnatomica, ItemMetrica[]>> {
  if (!m) return {};
  const out: Partial<Record<RegiaoAnatomica, ItemMetrica[]>> = {};
  const push = (r: RegiaoAnatomica, it: ItemMetrica) => {
    (out[r] ??= []).push(it);
  };

  // Terços verticais: ratio1 (sup/médio) e ratio2 (médio/inferior). Faixa de referência da
  // literatura usada em tercos.ts (0.90–1.11). Superior→testa; inferior→mento.
  const tStatus = normStatus(m.tercos.status);
  push("testa", {
    metrica: "Terço superior / médio",
    valorTexto: fmtRatio(m.tercos.ratio1),
    faixaTexto: fmtFaixa(0.9, 1.11),
    status: tStatus,
    leitura: leituraDir("Terço superior", tStatus, m.tercos.ratio1 > 1.11),
  });
  push("mento", {
    metrica: "Terço médio / inferior",
    valorTexto: fmtRatio(m.tercos.ratio2),
    faixaTexto: fmtFaixa(0.9, 1.11),
    status: tStatus,
    leitura: leituraDir("Terço inferior", tStatus, m.tercos.ratio2 < 0.9),
  });

  // Quintos: ratioFifth (largura facial / 5 olhos) ancora nos OLHOS → periorbital;
  // ratioAlar (base do nariz / intercantal) → nariz. Faixa vem do próprio cálculo (fonte).
  const qStatus = normStatus(m.quintos.status);
  push("periorbital", {
    metrica: "Largura facial / 5 olhos",
    valorTexto: fmtRatio(m.quintos.ratioFifth),
    faixaTexto: "≈ 1.00 (referência neoclássica; varia por população)",
    status: qStatus,
    leitura: leituraDir("Largura facial em quintos", qStatus, m.quintos.ratioFifth > 1),
  });
  push("nariz", {
    metrica: "Base alar / intercantal",
    valorTexto: fmtRatio(m.quintos.ratioAlar),
    faixaTexto: "≈ 1.00 (varia por população)",
    status: qStatus,
    leitura:
      qStatus === "dentro"
        ? "Base do nariz dentro da faixa de referência."
        : m.quintos.ratioAlar > 1
          ? "Base do nariz mais larga que a faixa de referência (variação pode ser normal)."
          : "Base do nariz mais estreita que a faixa de referência.",
  });

  return out;
}

/** Ângulos de perfil, distribuídos por região anatômica. Cada ângulo declara os pontos de
 *  que precisa; se faltam, entra como "requer marcação de perfil" (não conta no resumo). */
const ANGULO_PARA_REGIAO: Record<string, Exclude<RegiaoAnatomica, "simetria">> = {
  nasofrontal: "nariz",
  nasolabial: "nariz",
  nasofacial: "nariz",
  goode: "nariz",
  convexidade: "mento",
  mentolabial: "mento",
  cervicomental: "mento",
};

function itensPerfil(angulos: AngulosPerfilResult | null): Partial<Record<RegiaoAnatomica, ItemMetrica[]>> {
  if (!angulos) return {};
  const out: Partial<Record<RegiaoAnatomica, ItemMetrica[]>> = {};
  for (const a of angulos.angulos) {
    const regiao = ANGULO_PARA_REGIAO[a.id];
    if (!regiao) continue;
    const requerPerfil = !!(a.faltam && a.faltam.length > 0);
    const status = requerPerfil ? "atencao" : normStatus(a.status);
    const item: ItemMetrica = {
      metrica: a.nome,
      valorTexto: requerPerfil ? null : a.unidade === "" ? fmtRatio(a.valor) : fmtGrau(a.valor),
      faixaTexto: fmtFaixaGrau(a.idealMin, a.idealMax, a.unidade),
      status,
      leitura: requerPerfil ? "Requer marcação de perfil." : a.nota,
      requerPerfil,
    };
    (out[regiao] ??= []).push(item);
  }
  return out;
}

/** Item da seção de simetria (global) — a partir de `FacialMetrics.simetria`. */
function itensSimetria(m: FacialMetrics | null): ItemMetrica[] {
  if (!m) return [];
  const s = normStatus(m.simetria.status);
  return [
    {
      metrica: "Assimetria média",
      valorTexto: Number.isFinite(m.simetria.globalPct) ? `${m.simetria.globalPct.toFixed(1)}%` : "—",
      faixaTexto: "≤ 3% (variação normal)",
      status: s,
      leitura: m.simetria.nota,
    },
    {
      metrica: "Desvio do mento",
      valorTexto: Number.isFinite(m.simetria.desvioMentoMm) ? `${m.simetria.desvioMentoMm.toFixed(1)} mm` : "—",
      faixaTexto: "próximo ao eixo médio",
      status: s,
      leitura:
        s === "dentro"
          ? "Mento alinhado ao eixo médio (dentro da variação normal)."
          : "Desvio lateral do mento em relação ao eixo médio — avaliar na consulta.",
    },
  ];
}

/**
 * Monta o relatório automático região por região. PURA e testável (sem DOM/store).
 * As faixas de referência por sexo/etnia JÁ vêm embutidas em `metrics`/`angulos` (calculados
 * a montante por `computeMetrics`/`computeAngulosPerfil`), por isso este passo não recebe
 * sexo/etnia — só apresenta o que já foi medido contra a faixa da população.
 * @param metrics métricas frontais (terços/quintos/simetria) ou null se não houver foto.
 * @param angulos ângulos de perfil ou null se não houver perfil marcado.
 * @param enabled procedimentos habilitados pelo profissional (settings).
 */
export function montarAnaliseAutomatica(
  metrics: FacialMetrics | null,
  angulos: AngulosPerfilResult | null,
  enabled: Record<string, boolean>,
): AnaliseAutomatica {
  const hips = hypothesesFromMetrics(metrics, angulos, enabled);

  // agrupa as hipóteses por região anatômica (via região do catálogo)
  const hipsPorRegiao = new Map<RegiaoAnatomica, Hypothesis[]>();
  for (const h of hips) {
    const proc = PROC_BY_ID[h.id];
    if (!proc) continue;
    const reg = REGIAO_CATALOGO_PARA_ANATOMICA[proc.regiao];
    const lista = hipsPorRegiao.get(reg);
    if (lista) lista.push(h);
    else hipsPorRegiao.set(reg, [h]);
  }

  const frontais = itensFrontais(metrics);
  const perfis = itensPerfil(angulos);

  const regioes: SecaoRegiao[] = ORDEM_REGIOES.map((regiao) => {
    const itens =
      regiao === "simetria"
        ? itensSimetria(metrics)
        : [...(frontais[regiao] ?? []), ...(perfis[regiao] ?? [])];
    return {
      regiao,
      label: LABEL_REGIAO[regiao],
      itens,
      sugestoes: regiao === "simetria" ? [] : (hipsPorRegiao.get(regiao) ?? []),
    };
  });

  // resumo = CONTAGEM factual (não é escore). Só itens com valor entram (requerPerfil fora).
  const resumoFaixas: ResumoFaixas = { dentro: 0, atencao: 0, fora: 0, total: 0 };
  for (const sec of regioes) {
    for (const it of sec.itens) {
      if (it.requerPerfil) continue;
      resumoFaixas[it.status] += 1;
      resumoFaixas.total += 1;
    }
  }

  return { regioes, planoSugerido: hips, resumoFaixas };
}
