// Limites REAIS da deformação. Cada região tem um deslocamento máximo plausível
// (em fração da largura facial ≈ unidade normalizada). Impede "rosto impossível":
// olho/órbita movem pouco; lábios/bochecha/queixo movem mais. O limite é escolhido
// pela região clínica mais próxima do ponto editado.

import type { Landmarks } from "../../types";
import { REGIOES, type RegiaoId } from "../../data/landmarks-regioes";

// Deslocamento máximo (normalizado [0..1] da largura da imagem) por região.
// Calibrado para resultados PLAUSÍVEIS: num rosto ~1000px (mmPerPx ~0,3), 0.04 ≈ 12 mm.
// Filler de mento projeta ~2–6 mm na prática — o teto da simulação fica acima disso, mas
// longe do grotesco. (Audit clínico: evitar 'rosto impossível'.)
const MAX_BY_REGION: Record<RegiaoId, number> = {
  periorbital: 0.018,
  "nasal-dorso": 0.02,
  "nasal-ponta": 0.025,
  glabela: 0.025,
  testa: 0.03,
  temporas: 0.035,
  nasolabial: 0.03,
  malar: 0.045,
  labios: 0.04,
  masseter: 0.035,
  mandibula: 0.04,
  mento: 0.04,
};

const DEFAULT_MAX = 0.035;

export interface RegionLimit {
  regiaoId: RegiaoId | null;
  regiao: string;
  maxNorm: number;
}

/** Média x,y dos landmarks em `idx` presentes em `lms` (0.5,0.5 se nenhum encontrado). */
function centroidOf(lms: Landmarks, idx: number[]): { x: number; y: number } {
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (const i of idx) {
    if (lms[i]) {
      sx += lms[i].x;
      sy += lms[i].y;
      n++;
    }
  }
  return { x: n ? sx / n : 0.5, y: n ? sy / n : 0.5 };
}

/**
 * Centroides de cada região (cacheável por conjunto de landmarks).
 * Regiões bilaterais com `lados` preenchido geram DOIS centroides (um por lado),
 * ambos com o mesmo `id` — evita que a média colapse os dois lados na linha média
 * e faça `limitAt` escolher o lado errado.
 */
export function regionCentroids(lms: Landmarks): Array<{ id: RegiaoId; x: number; y: number }> {
  const out: Array<{ id: RegiaoId; x: number; y: number }> = [];
  for (const id of Object.keys(REGIOES) as RegiaoId[]) {
    const regiao = REGIOES[id];
    if (regiao.lados) {
      out.push({ id, ...centroidOf(lms, regiao.lados.direita) });
      out.push({ id, ...centroidOf(lms, regiao.lados.esquerda) });
    } else {
      out.push({ id, ...centroidOf(lms, regiao.indices) });
    }
  }
  return out;
}

/** Região clínica mais próxima de (x,y) + limite de deslocamento. */
export function limitAt(x: number, y: number, centroids: ReturnType<typeof regionCentroids>): RegionLimit {
  let best: { id: RegiaoId; d: number } | null = null;
  for (const c of centroids) {
    const d = Math.hypot(c.x - x, c.y - y);
    if (!best || d < best.d) best = { id: c.id, d };
  }
  if (!best) return { regiaoId: null, regiao: "—", maxNorm: DEFAULT_MAX };
  return { regiaoId: best.id, regiao: REGIOES[best.id].nome, maxNorm: MAX_BY_REGION[best.id] ?? DEFAULT_MAX };
}

/** Clampa um vetor de deslocamento à magnitude máxima. */
export function clampVec(dx: number, dy: number, max: number): { dx: number; dy: number } {
  const m = Math.hypot(dx, dy);
  if (m <= max || m === 0) return { dx, dy };
  const k = max / m;
  return { dx: dx * k, dy: dy * k };
}
