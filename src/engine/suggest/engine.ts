// Motor de sugestão. Dois caminhos:
//  (1) suggestForRegion — a partir de um movimento no editor (região + deslocamento) →
//      procedimentos habilitados daquela região, com material estimado e fidedignidade.
//  (2) hypothesesFromMetrics — a partir dos desvios das métricas (terços/quintos/ângulos)
//      → hipóteses para avaliação (como o painel do print), sem precisar editar.
// Tudo é HEURÍSTICA + disclaimer; nunca prescrição.

import type { AngulosPerfilResult, FacialMetrics } from "../../types";
import {
  PROCEDURE_CATALOG,
  CONTRAINDICACOES,
  DOSE_CAP,
  type Agente,
  type Categoria,
  type MaterialFaixa,
  type MetricaAfetada,
  type Procedimento,
} from "../../data/procedure-catalog";
import type { RegiaoId } from "../../data/landmarks-regioes";
import { computeFidelity } from "./fidelity";

export interface Suggestion {
  id: string;
  nome: string;
  categoria: Categoria;
  agente: string;
  materialTexto: string | null;
  tempoTexto: string | null;
  fidelidade: number;
  tier: string;
  evidencia: string;
  racional: string;
  disclaimer: string;
  contraindicacoes: string[];
}

function materialTexto(m: MaterialFaixa, ratio: number): string {
  const v = m.min + (m.max - m.min) * Math.min(1, Math.max(0, ratio));
  const r = m.unidade === "ml" ? v.toFixed(1) : String(Math.round(v));
  return `${r} ${m.unidade}${m.porLado ? " (por lado)" : ""}`;
}

function tempoTexto(p: Procedimento): string | null {
  if (p.tempoMin[0] === 0 && p.tempoMin[1] === 0) return null;
  return `${p.tempoMin[0]}–${p.tempoMin[1]} min`;
}

const CAT_ORDER: Record<Categoria, number> = {
  injetavel: 0,
  "nao-cirurgico": 1,
  "cirurgico-encaminhamento": 2,
};

// ===== Semântica GESTO ↔ AGENTE (2026-07-06, auditoria clínica) =====
// "Inflar" perto da glabela somava Toxina ao plano — toxina não adiciona volume. O gesto
// carrega intenção clínica: inflar(+) = VOLUME (só preenchedor/ml); reduzir(−) = REDUÇÃO
// (só toxina/U — miorrelaxamento, ex. masseter). Push/arrasto/esticar são reposicionamento
// estrutural — neutros (qualquer agente da região segue elegível, comportamento anterior).

export type GestoEdicao = "volume" | "reducao" | "neutro";

/** Classifica a intenção clínica de uma edição geométrica. */
export function gestoDaEdicao(e: { type: string; scale?: number }): GestoEdicao {
  if (e.type === "inflate") return (e.scale ?? 0) < 0 ? "reducao" : "volume";
  return "neutro";
}

/** true quando o agente do procedimento é compatível com a intenção do gesto. */
export function agenteCompativelComGesto(unidade: MaterialFaixa["unidade"], gesto: GestoEdicao): boolean {
  if (gesto === "neutro") return true;
  return unidade === "ml" ? gesto === "volume" : gesto === "reducao";
}

/** Sugestões a partir de um movimento no editor (região + deslocamento). */
export function suggestForRegion(
  regiaoId: RegiaoId | null,
  dispNorm: number,
  regionMaxNorm: number,
  dispMm: number,
  regiaoLabel: string,
  enabled: Record<string, boolean>,
  qa = 1,
  gesto: GestoEdicao = "neutro",
): Suggestion[] {
  if (!regiaoId) return [];
  const ratio = regionMaxNorm > 0 ? dispNorm / regionMaxNorm : 0;
  const procs = PROCEDURE_CATALOG.filter(
    (p) =>
      p.regiao === regiaoId &&
      enabled[p.id] &&
      (!p.material || agenteCompativelComGesto(p.material.unidade, gesto)),
  );

  return procs
    .map((p) => {
      const fid = computeFidelity(dispNorm, regionMaxNorm, qa);
      return {
        id: p.id,
        nome: p.nome,
        categoria: p.categoria,
        agente: p.agente,
        materialTexto: p.material ? materialTexto(p.material, ratio) : null,
        tempoTexto: tempoTexto(p),
        fidelidade: p.material ? fid.valor : Math.min(65, fid.valor), // cirúrgico = hipótese
        tier: p.material ? fid.tier : "HYPOTHESIS",
        evidencia: p.evidencia,
        racional: `${p.oQueFaz} Estimativa a partir de ${dispMm.toFixed(1)} mm de ajuste em ${regiaoLabel}.`,
        disclaimer: p.disclaimer,
        contraindicacoes: CONTRAINDICACOES[p.agente] ?? [],
      };
    })
    .sort((a, b) => CAT_ORDER[a.categoria] - CAT_ORDER[b.categoria] || b.fidelidade - a.fidelidade);
}

export interface Hypothesis {
  id: string;
  nome: string;
  categoria: Categoria;
  agente: string;
  confianca: number; // 0..1
  racional: string;
  disclaimer: string;
  contraindicacoes: string[];
}

/** Hipóteses para avaliação a partir dos desvios das métricas (sem editar). */
export function hypothesesFromMetrics(
  metrics: FacialMetrics | null,
  angulos: AngulosPerfilResult | null,
  enabled: Record<string, boolean>,
  sulcos?: Record<string, number>, // ADITIVO: procedimentoId -> severidade 0..1 (relevo 3D)
): Hypothesis[] {
  const desvios = new Map<MetricaAfetada, number>(); // métrica → severidade (0..1)
  const bump = (m: MetricaAfetada, sev: number) => desvios.set(m, Math.max(desvios.get(m) ?? 0, sev));

  if (metrics) {
    const sev = (s: string) => (s === "fora" ? 0.78 : s === "atencao" ? 0.55 : 0);
    if (metrics.tercos.status !== "ideal") bump("tercos", sev(metrics.tercos.status));
    if (metrics.quintos.status !== "ideal") bump("quintos", sev(metrics.quintos.status));
    if (metrics.simetria.status !== "ideal") bump("simetria", sev(metrics.simetria.status));
  }
  if (angulos) {
    for (const a of angulos.angulos) {
      if (a.faltam) continue;
      if (a.status === "fora") bump(a.id as MetricaAfetada, 0.72);
      else if (a.status === "atencao") bump(a.id as MetricaAfetada, 0.5);
    }
  }

  const out = new Map<string, Hypothesis>();
  for (const p of PROCEDURE_CATALOG) {
    if (!enabled[p.id]) continue;
    let best = 0;
    let metricaGatilho: MetricaAfetada | null = null;
    for (const m of p.metricas) {
      const sev = desvios.get(m) ?? 0;
      if (sev > best) {
        best = sev;
        metricaGatilho = m;
      }
    }
    if (best <= 0 || !metricaGatilho) continue;
    out.set(p.id, {
      id: p.id,
      nome: p.nome,
      categoria: p.categoria,
      agente: p.agente,
      confianca: Math.round(best * 100) / 100,
      racional: `${p.oQueFaz} Sugerido por desvio em "${metricaGatilho}".`,
      disclaimer: p.disclaimer,
      contraindicacoes: CONTRAINDICACOES[p.agente] ?? [],
    });
  }
  // ADITIVO: procedimentos de SULCO/DEPRESSAO (relevo 3D) que nao tem metrica de proporcao
  // e por isso nunca disparariam pelo laco acima (ex.: ah-nasolabial, ah-tear tem metricas: []).
  // Sem `sulcos`, este bloco nao executa -> comportamento identico ao anterior.
  if (sulcos) {
    for (const p of PROCEDURE_CATALOG) {
      if (!enabled[p.id]) continue;
      const sev = sulcos[p.id] ?? 0;
      if (sev <= 0) continue;
      const conf = Math.round(sev * 100) / 100;
      const existente = out.get(p.id);
      if (existente) {
        // ja sugerido por metrica: mantem a maior confianca, sem duplicar
        if (conf > existente.confianca) existente.confianca = conf;
        continue;
      }
      out.set(p.id, {
        id: p.id,
        nome: p.nome,
        categoria: p.categoria,
        agente: p.agente,
        confianca: conf,
        racional: `${p.oQueFaz} Sugerido por relevo (sulco/depressao) detectado na profundidade 3D.`,
        disclaimer: p.disclaimer,
        contraindicacoes: CONTRAINDICACOES[p.agente] ?? [],
      });
    }
  }

  return [...out.values()].sort((a, b) => b.confianca - a.confianca);
}

// ===== Teto de DOSE SOMADA (segurança clínica) =====
// O profissional pode planejar vários procedimentos numa mesma sessão. Cada movimento no
// editor estima um material; aqui SOMAMOS por agente (AH em ml, toxina em U) e comparamos
// com os tetos de segurança (DOSE_CAP). Dedup por procedimento — repetir a edição na mesma
// região refina, não soma um novo produto. `porLado` conta os dois lados (dose total da sessão).

export interface PlanItem {
  id: string;
  nome: string;
  agente: Agente;
  unidade: MaterialFaixa["unidade"];
  quantidade: number;
}

export interface DoseTotals {
  ahMl: number;
  btxU: number;
}

/** Plano de material a partir das edições já clampadas (região + deslocamento).
 *  `gesto` filtra o agente por intenção clínica (volume→ml, redução→U); ausente = neutro. */
export function planFromEdits(
  items: Array<{ regiaoId: RegiaoId | null; mag: number; maxNorm: number; gesto?: GestoEdicao }>,
  enabled: Record<string, boolean>,
): PlanItem[] {
  const byProc = new Map<string, PlanItem>();
  for (const it of items) {
    if (!it.regiaoId) continue;
    const ratio = it.maxNorm > 0 ? Math.min(1, Math.max(0, it.mag / it.maxNorm)) : 0;
    for (const p of PROCEDURE_CATALOG) {
      if (p.regiao !== it.regiaoId || !enabled[p.id] || !p.material) continue;
      if (!agenteCompativelComGesto(p.material.unidade, it.gesto ?? "neutro")) continue;
      const m = p.material;
      const quantidade = (m.min + (m.max - m.min) * ratio) * (m.porLado ? 2 : 1);
      const prev = byProc.get(p.id);
      if (!prev || quantidade > prev.quantidade) {
        byProc.set(p.id, { id: p.id, nome: p.nome, agente: p.agente, unidade: m.unidade, quantidade });
      }
    }
  }
  return [...byProc.values()];
}

/** Soma por agente, na unidade que tem teto de segurança (AH ml, toxina U). */
export function doseTotals(plan: PlanItem[]): DoseTotals {
  let ahMl = 0;
  let btxU = 0;
  for (const p of plan) {
    if (p.agente === "Ácido hialurônico" && p.unidade === "ml") ahMl += p.quantidade;
    else if (p.agente === "Toxina botulínica" && p.unidade === "U") btxU += p.quantidade;
  }
  return { ahMl: Math.round(ahMl * 10) / 10, btxU: Math.round(btxU) };
}

/** Avisos quando a dose somada excede o teto de segurança da sessão/janela. O AH é por
 *  SESSÃO; a toxina é por 90 DIAS — então some `priorBtxU` (toxina já aplicada na janela). */
export function doseWarnings(t: DoseTotals, priorBtxU = 0): string[] {
  const w: string[] = [];
  if (t.ahMl > DOSE_CAP.ah_ml_sessao) {
    w.push(`AH somado ${t.ahMl.toFixed(1)} ml excede o teto de ${DOSE_CAP.ah_ml_sessao} ml/sessão — fracionar em mais de uma sessão.`);
  }
  const btxJanela = t.btxU + priorBtxU;
  if (btxJanela > DOSE_CAP.btx_u_90d) {
    const extra = priorBtxU > 0 ? ` (${priorBtxU} U já aplicados na janela + ${t.btxU} U deste plano)` : "";
    w.push(`Toxina na janela de 90 dias = ${btxJanela} U excede o teto de ${DOSE_CAP.btx_u_90d} U${extra}.`);
  }
  return w;
}

/** Soma a toxina (U) aplicada nos últimos `dias` (janela móvel real, por data). Para o teto
 *  de 90 dias, que NÃO pode ser avaliado olhando só a sessão atual. */
export function toxinaNaJanela(
  sessoesAnteriores: Array<{ criadoEm: number; btxU: number }>,
  agoraMs: number,
  dias = 90,
): number {
  const limite = agoraMs - dias * 24 * 60 * 60 * 1000;
  return sessoesAnteriores
    .filter((s) => s.criadoEm >= limite)
    .reduce((soma, s) => soma + (s.btxU || 0), 0);
}
