// Auto-análise PASSO 2 — SIMULAÇÃO AUTOMÁTICA. Transforma o plano sugerido (Hypothesis[] da
// análise automática) num conjunto INICIAL de edições geométricas (warps) que o profissional
// depois REFINA no editor manual. NÃO é prescrição — é um ponto de partida arrastável/desfazível.
//
// Conservador e SEGURO por construção: reusa 100% o aparato de segurança já existente e testado —
//  • posição: pontos de injeção clinicamente reais (`resolveAnchor`/`pointSetsForProcedure`);
//  • magnitude: fração pequena do teto da região (`limitAt`), escalada pela confiança da hipótese;
//  • anti-dobra: cada edição passa por `safeEdit` (Jacobiano) — a malha nunca inverte;
//  • teto de dose: o conjunto é gated por `dosePlanFromEdits` (mesmo cálculo do editor/laudo) —
//    um ponto que estouraria o DOSE_CAP é REDUZIDO (busca binária) ou DESCARTADO.
// Nenhum arquivo de engine (clamps/field/jacobian/plan) é modificado.

import type { GeometricEdit, Landmarks } from "../../types";
import type { RegiaoId } from "../../data/landmarks-regioes";
import type { Hypothesis } from "./engine";
import { regionCentroids, limitAt, clampVec } from "../warp/clamps";
import { safeEdit, scaleEdit } from "../warp/jacobian";
import { dosePlanFromEdits } from "../warp/plan";
import { resolveAnchor, pointSetsForProcedure } from "../../data/injection-points";
import { PROC_BY_ID } from "../../data/procedure-catalog";

// Direção clínica do deslocamento (vetor unitário no espaço da imagem: +x = direita, +y = baixo),
// por região. É o "para que lado o volume vai" — revisável de relance, no mesmo espírito da tabela
// MAX_BY_REGION de clamps.ts. Canônico p/ o lado ESQUERDO da imagem; o dx é ESPELHADO no lado
// direito (x<0.5) na hora de aplicar (bilateral). Toxina ignora isto (magnitude forçada baixa).
export const DIRECTION_BY_REGION: Record<RegiaoId, { dx: number; dy: number }> = {
  mento: { dx: 0, dy: 1 }, // alonga o terço inferior (projeção frontal lê como descida)
  malar: { dx: 0.7, dy: -0.71 }, // maçã sobe e sai
  mandibula: { dx: 0.97, dy: 0.24 }, // contorno projeta lateral
  temporas: { dx: 1, dy: 0 }, // preenche a fossa temporal (lateral)
  labios: { dx: 0, dy: -1 }, // ajustado por sub-ponto (acima/abaixo do centro da boca)
  nasolabial: { dx: 0.3, dy: -0.95 }, // preenche o sulco (levemente pra cima/medial)
  periorbital: { dx: 0, dy: -0.3 }, // zona de risco — magnitude já minúscula
  "nasal-dorso": { dx: 0, dy: -1 }, // dorso, só linha média
  "nasal-ponta": { dx: 0, dy: -1 },
  testa: { dx: 0, dy: -1 }, // toxina
  glabela: { dx: 0, dy: -1 }, // toxina
  masseter: { dx: 1, dy: 0 }, // toxina
};

export const BASE_FRACTION = 0.35; // fração conservadora do maxNorm da região (é um ponto de partida)
export const TOXIN_MAGNITUDE_SCALE = 0.06; // toxina relaxa, não volumiza → nudge quase-invisível
export const MIN_USEFUL_FRACTION = 0.08; // abaixo disto, descarta em vez de "reduzir a nada"
const AUTO_RADIUS = 0.11; // raio normalizado dos pontos gerados (perto do brush padrão 0.13)

export type AutoSimularStatus = "aceito" | "reduzido" | "descartado";

export interface AutoSimularItem {
  pontoId: string;
  procedimento: string;
  status: AutoSimularStatus;
  fator: number; // 1 = sem redução; <1 = reduzido; 0 = descartado
  motivo?: string;
}

export interface AutoSimularResult {
  edits: GeometricEdit[];
  /** ids dos ProcedurePointSet semeados — vira `activeRegions` do editor (pontos que aparecem). */
  regionIds: string[];
  /** um item por PONTO tentado — granularidade de auditoria (aceito/reduzido/descartado). */
  itens: AutoSimularItem[];
  totals: { ahMl: number; btxU: number };
  avisos: string[];
}

function isToxina(agente: string): boolean {
  return agente === "Toxina botulínica";
}

/**
 * Gera o conjunto inicial de warps a partir do plano sugerido. PURA e testável (sem DOM/store).
 * @param plano hipóteses (já priorizadas por confiança) de `montarAnaliseAutomatica().planoSugerido`.
 * @param landmarks landmarks detectados do rosto.
 * @param imgW/imgH dimensões da imagem (px) — pros pontos por offset.
 * @param mmPerPx escala (0 = só pontos por landmark resolvem; offsets são pulados).
 * @param enabled procedimentos habilitados nas configurações.
 * @param priorBtxU toxina (U) já aplicada na janela de 90 dias (entra no gating de dose).
 */
export function autoSimular(
  plano: Hypothesis[],
  landmarks: Landmarks,
  imgW: number,
  imgH: number,
  mmPerPx: number,
  enabled: Record<string, boolean>,
  priorBtxU = 0,
): AutoSimularResult {
  const centroids = regionCentroids(landmarks);
  const labiosC = centroids.find((c) => c.id === "labios");
  const accepted: GeometricEdit[] = [];
  const itens: AutoSimularItem[] = [];
  const regionIds = new Set<string>();
  let idc = 0;

  const doseAvisos = (extra: GeometricEdit): number =>
    dosePlanFromEdits([...accepted, extra], landmarks, enabled, priorBtxU).avisos.length;

  for (const h of plano) {
    const proc = PROC_BY_ID[h.id];
    if (!proc) continue;
    // cirúrgico = hipótese de encaminhamento, sem geometria a simular
    if (proc.categoria === "cirurgico-encaminhamento") {
      itens.push({ pontoId: h.id, procedimento: h.nome, status: "descartado", fator: 0, motivo: "procedimento cirúrgico — sem simulação geométrica" });
      continue;
    }
    const sets = pointSetsForProcedure(h.id);
    if (sets.length === 0) continue; // sem pontos mapeados
    const set = sets[0]; // variante primária (ex.: mento lateral) — o profissional troca no editor
    const toxina = isToxina(h.agente);
    const dirBase = DIRECTION_BY_REGION[set.regiaoId] ?? { dx: 0, dy: -1 };

    for (const pt of set.points) {
      const pos = resolveAnchor(pt.anchor, landmarks, mmPerPx, imgW, imgH);
      if (!pos) continue;
      const lim = limitAt(pos.x0, pos.y0, centroids);
      const maxNorm = lim.maxNorm;

      // direção: espelha dx no lado direito da imagem (x<0.5). Lábios: pra fora da linha da boca.
      let dx = dirBase.dx * (pos.x0 < 0.5 ? -1 : 1);
      let dy = dirBase.dy;
      if (set.regiaoId === "labios" && labiosC) {
        dx = 0;
        dy = pos.y0 < labiosC.y ? -1 : 1;
      }

      const mag = toxina ? TOXIN_MAGNITUDE_SCALE * maxNorm : BASE_FRACTION * maxNorm * h.confianca;
      const v = clampVec(dx * mag, dy * mag, maxNorm);
      const candidate: GeometricEdit = {
        id: `as${++idc}`,
        type: "push",
        cx: pos.x0,
        cy: pos.y0,
        dx: v.dx,
        dy: v.dy,
        radius: AUTO_RADIUS,
        regiao: lim.regiao,
        regiaoId: lim.regiaoId ?? set.regiaoId,
      };

      let safe = safeEdit(accepted, candidate); // anti-dobra PRIMEIRO
      if (doseAvisos(safe) > 0) {
        // este ponto estouraria o teto de dose — busca binária do maior fator que ainda cabe
        let lo = 0;
        let hi = 1;
        for (let i = 0; i < 14; i++) {
          const mid = (lo + hi) / 2;
          if (doseAvisos(safeEdit(accepted, scaleEdit(candidate, mid))) > 0) hi = mid;
          else lo = mid;
        }
        if (lo < MIN_USEFUL_FRACTION) {
          itens.push({ pontoId: pt.id, procedimento: h.nome, status: "descartado", fator: 0, motivo: "excederia o teto de dose (DOSE_CAP)" });
          continue;
        }
        safe = safeEdit(accepted, scaleEdit(candidate, lo));
        itens.push({ pontoId: pt.id, procedimento: h.nome, status: "reduzido", fator: Math.round(lo * 100) / 100, motivo: "reduzido para caber no teto de dose" });
      } else {
        itens.push({ pontoId: pt.id, procedimento: h.nome, status: "aceito", fator: 1 });
      }
      accepted.push(safe);
      regionIds.add(set.id);
    }
  }

  const dose = dosePlanFromEdits(accepted, landmarks, enabled, priorBtxU);
  return { edits: accepted, regionIds: [...regionIds], itens, totals: dose.totals, avisos: dose.avisos };
}
