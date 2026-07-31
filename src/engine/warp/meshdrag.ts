// Arrasto PROPAGADO PELA MALHA ("meshdrag") — 2026-07-06, feedback do Rafa: arrastar um
// ponto de injeção criava um calombo local ("bico") em vez de mover a feição INTEIRA fundida
// com as margens. Aqui o deslocamento do ponto-âncora se propaga por distância GEODÉSICA
// sobre a tesselação do FaceMesh (reusa mesh-propagate.ts): o vizinho conectado a 10 mm na
// jawline recebe ~87% do movimento (antes: 26% ou zero) — a curva anatômica acompanha unida.
//
// Arquitetura: o edit "meshdrag" guarda só {anchorIndex, dx, dy, radius} (serializável,
// sessões salvas continuam leves). O CAMPO denso de pesos é derivado daqui, 1× por
// (âncora, raio), num grid (GRID_N+1)² amostrado por bilinear em displacementAt — o peso
// NÃO depende de dx/dy, então arrastar (que muda dx/dy a cada frame) não recomputa nada.
//
// O contexto (landmarks + adjacência + vizinhos-mais-próximos por nó do grid) é registrado
// 1× por foto via registerMeshContext — módulo com estado, mesmo padrão do cache de
// centroides: displacementAt continua puro do ponto de vista dos edits.

import type { Landmarks } from "../../types";
import { buildAdjacency, geodesicDistances, meshFalloff } from "./mesh-propagate";

/** Resolução do grid de pesos (bilinear entre nós → campo suave). 64 ≈ nó a cada 4,7 mm. */
const GRID_N = 64;
/** Nº de landmarks vizinhos usados na densificação IDW de cada nó do grid. */
const KNN = 8;
/** Fora do casco dos landmarks o peso decai (a pele "continua" um pouco além da silhueta,
 *  mas o FUNDO da foto não pode acompanhar o arrasto): fade 1 até EDGE_PLATEAU da borda,
 *  cosseno → 0 ao longo de EDGE_FADE. Normalizado pela largura da imagem. */
const EDGE_PLATEAU = 0.025;
const EDGE_FADE = 0.055;
/** Teto de entradas no cache de grids de peso (LRU simples por inserção). */
const CACHE_MAX = 24;

interface MeshContext {
  lms: Landmarks;
  adj: Map<number, Array<[number, number]>>;
  /** por nó do grid: índices dos KNN landmarks + peso IDW 1/(d²+ε) + dist ao mais próximo. */
  nnIdx: Uint16Array;
  nnW: Float32Array;
  nnNearest: Float32Array;
  /** cache de grids de peso por `${anchorIndex}:${radius}`. */
  grids: Map<string, Float32Array>;
}

let ctx: MeshContext | null = null;

function cosFade(d: number, plateau: number, fade: number): number {
  const t = Math.min(1, Math.max(0, (d - plateau) / fade));
  return 0.5 * (1 + Math.cos(Math.PI * t));
}

/** Registra o contexto da foto atual (chamar quando os landmarks da detecção mudarem).
 *  Idempotente por referência: re-registrar os MESMOS landmarks não recomputa nada. */
export function registerMeshContext(lms: Landmarks): void {
  if (ctx && ctx.lms === lms) return;
  const adj = buildAdjacency(lms);
  const nodes = (GRID_N + 1) * (GRID_N + 1);
  const nnIdx = new Uint16Array(nodes * KNN);
  const nnW = new Float32Array(nodes * KNN);
  const nnNearest = new Float32Array(nodes);

  // KNN por varredura com heap implícito de tamanho fixo (KNN é pequeno; 478 candidatos)
  const bestD = new Float64Array(KNN);
  const bestI = new Int32Array(KNN);
  for (let j = 0; j <= GRID_N; j++) {
    for (let i = 0; i <= GRID_N; i++) {
      const node = j * (GRID_N + 1) + i;
      const x = i / GRID_N;
      const y = j / GRID_N;
      bestD.fill(Infinity);
      bestI.fill(-1);
      for (let l = 0; l < lms.length; l++) {
        const dx = lms[l].x - x;
        const dy = lms[l].y - y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= bestD[KNN - 1]) continue;
        // insere ordenado (lista minúscula — inserção direta é mais rápida que sort)
        let k = KNN - 1;
        while (k > 0 && bestD[k - 1] > d2) {
          bestD[k] = bestD[k - 1];
          bestI[k] = bestI[k - 1];
          k--;
        }
        bestD[k] = d2;
        bestI[k] = l;
      }
      for (let k = 0; k < KNN; k++) {
        nnIdx[node * KNN + k] = bestI[k] >= 0 ? bestI[k] : 0;
        nnW[node * KNN + k] = bestI[k] >= 0 ? 1 / (bestD[k] + 1e-8) : 0;
      }
      nnNearest[node] = Math.sqrt(bestD[0]);
    }
  }
  ctx = { lms, adj, nnIdx, nnW, nnNearest, grids: new Map() };
}

/** true quando há contexto registrado (o editor registrou a foto atual). */
export function hasMeshContext(): boolean {
  return ctx !== null;
}

/** Grid de pesos do arrasto propagado para (âncora, raio) — cacheado. */
function weightGrid(anchorIndex: number, radius: number): Float32Array {
  const c = ctx!;
  const key = `${anchorIndex}:${radius}`;
  const hit = c.grids.get(key);
  if (hit) return hit;

  const dmap = geodesicDistances(anchorIndex, c.adj, radius * 1.02);
  const nodes = (GRID_N + 1) * (GRID_N + 1);
  const grid = new Float32Array(nodes);
  for (let node = 0; node < nodes; node++) {
    let sum = 0;
    let sumW = 0;
    for (let k = 0; k < KNN; k++) {
      const w = c.nnW[node * KNN + k];
      if (w === 0) continue;
      const geo = dmap.get(c.nnIdx[node * KNN + k]);
      sum += w * (geo === undefined ? 0 : meshFalloff(geo, radius));
      sumW += w;
    }
    const base = sumW > 0 ? sum / sumW : 0;
    grid[node] = base * cosFade(c.nnNearest[node], EDGE_PLATEAU, EDGE_FADE);
  }
  if (c.grids.size >= CACHE_MAX) {
    const oldest = c.grids.keys().next().value;
    if (oldest !== undefined) c.grids.delete(oldest);
  }
  c.grids.set(key, grid);
  return grid;
}

/** Peso [0..1] do arrasto propagado no ponto (x,y) normalizado — bilinear no grid denso.
 *  Sem contexto registrado (ex.: edit de sessão salva antes do register), devolve 0
 *  (edit não some da pilha; só não deforma até o contexto chegar). */
export function meshdragWeightAt(anchorIndex: number, radius: number, x: number, y: number): number {
  if (!ctx || radius <= 0) return 0;
  const grid = weightGrid(anchorIndex, radius);
  const fx = Math.min(1, Math.max(0, x)) * GRID_N;
  const fy = Math.min(1, Math.max(0, y)) * GRID_N;
  const i0 = Math.min(GRID_N - 1, Math.floor(fx));
  const j0 = Math.min(GRID_N - 1, Math.floor(fy));
  const tx = fx - i0;
  const ty = fy - j0;
  const s = GRID_N + 1;
  const w00 = grid[j0 * s + i0];
  const w10 = grid[j0 * s + i0 + 1];
  const w01 = grid[(j0 + 1) * s + i0];
  const w11 = grid[(j0 + 1) * s + i0 + 1];
  return (w00 * (1 - tx) + w10 * tx) * (1 - ty) + (w01 * (1 - tx) + w11 * tx) * ty;
}

/** Índice do landmark mais próximo de (x,y) — âncora para arrastos que não nascem num
 *  landmark (pontos livres/calculados). */
export function nearestLandmarkIndex(lms: Landmarks, x: number, y: number): number {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < lms.length; i++) {
    const dx = lms[i].x - x;
    const dy = lms[i].y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD) {
      bestD = d2;
      best = i;
    }
  }
  return best;
}
