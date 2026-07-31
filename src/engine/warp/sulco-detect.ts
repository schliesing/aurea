// Detecção de SULCOS/DEPRESSÕES a partir do relevo 3D (aditivo — 2026-07).
//
// Motivação: hoje `hypothesesFromMetrics` (engine.ts) só reage a desvios de PROPORÇÃO
// (terços/quintos/ângulos). Procedimentos de sulco — "Sulco nasolabial" (ah-nasolabial) e
// "Olheira / tear trough" (ah-tear) — têm `metricas: []` no catálogo, ou seja NUNCA podiam
// ser sugeridos pela análise automática, porque nenhuma proporção os dispara. Um sulco é uma
// feição de RELEVO (concavidade local), não de proporção. Este módulo lê a curvatura do
// height-field 3D (já usada pelo overlay de curvatura) e transforma a concavidade nos sítios
// anatômicos dos sulcos numa severidade 0..1, que alimenta a predição SEM tocar no catálogo
// nem nos gatilhos por métrica existentes.
//
// TUDO É HEURÍSTICA: a severidade é a concavidade local RELATIVA ao relevo geral da própria
// face (escala-invariante), não uma medida clínica de profundidade em mm. Serve para PRIORIZAR
// hipóteses de avaliação — nunca é prescrição. A profundidade z do MediaPipe é aproximada e
// sensível a pose; combine com a `confiancaMm`/pose antes de dar peso clínico.

import type { Landmarks } from "../../types";
import { interpolateZ } from "./depth";
import { meanCurvatureGrid } from "./curvature";
import {
  ALAR_DIR,
  ALAR_ESQ,
  BOCA_CANTO_DIR,
  BOCA_CANTO_ESQ,
  OLHO_DIR_CANTO_INT,
  OLHO_ESQ_CANTO_INT,
  SULCO_MENTOLABIAL,
} from "../../data/face-landmarks";

export interface SulcoSeveridade {
  nasolabial: number; // sulco naso-labial (asa do nariz → canto da boca)
  tearTrough: number; // olheira / tear trough (abaixo da pálpebra inferior)
  mentolabial: number; // sulco mentolabial (abaixo do lábio inferior)
}

/** Percentil p (0..1) do |valor| de um Float32Array — escala adaptativa robusta a outliers. */
function absPercentile(arr: Float32Array, p: number): number {
  const a = Array.from(arr, (v) => Math.abs(v)).sort((x, y) => x - y);
  if (a.length === 0) return 0;
  const idx = Math.max(0, Math.min(a.length - 1, Math.round(p * (a.length - 1))));
  return a[idx];
}

/** Curvatura no nó de grade mais próximo do UV (x,y) — nearest, igual ao overlay. */
function curvAt(curv: Float32Array, n: number, x: number, y: number): number {
  const size = n + 1;
  const i = Math.max(0, Math.min(n, Math.round(x * n)));
  const j = Math.max(0, Math.min(n, Math.round(y * n)));
  return curv[j * size + i] ?? 0;
}

/** Média da CONCAVIDADE (parte positiva de H = sulco) amostrada em vários UV. */
function concavidadeMedia(curv: Float32Array, n: number, pts: Array<[number, number]>): number {
  if (pts.length === 0) return 0;
  let s = 0;
  for (const [x, y] of pts) s += Math.max(0, curvAt(curv, n, x, y));
  return s / pts.length;
}

/** Amostra alguns UV ao longo do segmento a→b (frações internas, evitando as pontas). */
function segmento(ax: number, ay: number, bx: number, by: number, k = 3): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let t = 1; t <= k; t++) {
    const f = t / (k + 1);
    out.push([ax + (bx - ax) * f, ay + (by - ay) * f]);
  }
  return out;
}

/**
 * Constrói o height-field (igual a WarpCanvas/CurvatureOverlay: interpolateZ sobre grade (N+1)²),
 * calcula a curvatura média e mede a concavidade RELATIVA nos sítios dos sulcos.
 * `N` = resolução da grade (default 48, igual ao overlay). Retorna severidade 0..1 por sulco.
 */
export function detectSulcos(lms: Landmarks, N = 48): SulcoSeveridade {
  const size = N + 1;
  const zGrid = new Float32Array(size * size);
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      zGrid[j * size + i] = interpolateZ(lms, i / N, j / N);
    }
  }
  const curv = meanCurvatureGrid(zGrid, N);
  // escala adaptativa: 85º percentil de |curvatura| da face → severidade fica em [0..1]
  const ref = absPercentile(curv, 0.85) || 1e-6;

  const P = (idx: number): [number, number] => [lms[idx].x, lms[idx].y];
  // nasolabial: dos DOIS lados, asa do nariz → canto da boca
  const [adx, ady] = P(ALAR_DIR);
  const [aex, aey] = P(ALAR_ESQ);
  const [bdx, bdy] = P(BOCA_CANTO_DIR);
  const [bex, bey] = P(BOCA_CANTO_ESQ);
  const nasoPts = [...segmento(adx, ady, bdx, bdy), ...segmento(aex, aey, bex, bey)];
  // tear-trough: logo abaixo do canto interno de cada olho (deslocamento p/ baixo ~4% da altura)
  const [odx, ody] = P(OLHO_DIR_CANTO_INT);
  const [oex, oey] = P(OLHO_ESQ_CANTO_INT);
  const DY = 0.045;
  const tearPts: Array<[number, number]> = [
    [odx, ody + DY], [odx - 0.02, ody + DY],
    [oex, oey + DY], [oex + 0.02, oey + DY],
  ];
  // mentolabial: em torno do ponto de sulco mentolabial
  const [mx, my] = P(SULCO_MENTOLABIAL);
  const mentoPts: Array<[number, number]> = [[mx, my], [mx - 0.03, my], [mx + 0.03, my]];

  const norm = (v: number) => Math.max(0, Math.min(1, v / ref));
  return {
    nasolabial: norm(concavidadeMedia(curv, N, nasoPts)),
    tearTrough: norm(concavidadeMedia(curv, N, tearPts)),
    mentolabial: norm(concavidadeMedia(curv, N, mentoPts)),
  };
}

/** Mapeia a severidade de cada sulco para o(s) id(s) de procedimento do catálogo. Só entra na
 *  predição um sulco cuja severidade passe de um piso (evita sugerir por ruído leve). */
export function sulcoProcedureSeverities(s: SulcoSeveridade, piso = 0.35): Record<string, number> {
  const out: Record<string, number> = {};
  const put = (id: string, v: number) => {
    if (v >= piso) out[id] = Math.max(out[id] ?? 0, v);
  };
  put("ah-nasolabial", s.nasolabial);
  put("ah-tear", s.tearTrough);
  // mentolabial reforça o preenchimento de mento (que já pode vir de proporção/convexidade)
  put("ah-mento", s.mentolabial);
  return out;
}
