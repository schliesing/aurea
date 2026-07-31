// Propagação de um arraste PELA MALHA (não só localmente). A partir de um landmark-âncora,
// calcula a distância GEODÉSICA (ao longo das arestas da tesselação FACEMESH) até cada landmark
// e converte em peso com decaimento suave. Assim, puxar um ponto move os vizinhos conectados —
// o rosto acompanha como uma malha elástica — em vez do deslocamento puramente local (euclidiano).
// Aditivo e PURO, 2026-07. Reusa FACEMESH.tesselation (~2556 arestas) já embarcado.

import type { Landmarks } from "../../types";
import { FACEMESH, type Edge } from "../../data/facemesh-connections";

/** Lista de adjacência ponderada pela distância euclidiana 2D entre landmarks conectados.
 *  Construída 1× por conjunto de landmarks (as posições mudam por foto). */
export function buildAdjacency(lms: Landmarks, edges: Edge[] = FACEMESH.tesselation): Map<number, Array<[number, number]>> {
  const adj = new Map<number, Array<[number, number]>>();
  const add = (a: number, b: number) => {
    const pa = lms[a], pb = lms[b];
    if (!pa || !pb) return;
    const w = Math.hypot(pa.x - pb.x, pa.y - pb.y);
    if (!adj.has(a)) adj.set(a, []);
    adj.get(a)!.push([b, w]);
  };
  for (const [a, b] of edges) { add(a, b); add(b, a); }
  return adj;
}

/** Dijkstra a partir de `origem` sobre a adjacência; devolve distância geodésica por nó,
 *  limitada a `maxDist` (nós além disso ficam Infinity e não recebem peso). Binary-heap-free
 *  (array scan) — a malha é pequena (478 nós), custo desprezível. */
export function geodesicDistances(
  origem: number,
  adj: Map<number, Array<[number, number]>>,
  maxDist = Infinity,
): Map<number, number> {
  const dist = new Map<number, number>();
  dist.set(origem, 0);
  const visited = new Set<number>();
  while (true) {
    // nó não-visitado de menor distância
    let u = -1, best = Infinity;
    for (const [n, d] of dist) {
      if (!visited.has(n) && d < best) { best = d; u = n; }
    }
    if (u === -1 || best > maxDist) break;
    visited.add(u);
    for (const [v, w] of adj.get(u) ?? []) {
      const nd = best + w;
      if (nd < (dist.get(v) ?? Infinity)) dist.set(v, nd);
    }
  }
  return dist;
}

/** Peso de propagação a partir da distância geodésica: 1 na origem, decai suave (cosseno)
 *  até 0 em `raio`. Fora do raio → 0. Mesma forma do falloff local, mas sobre a malha. */
export function meshFalloff(d: number, raio: number): number {
  if (raio <= 0 || !isFinite(d)) return 0;
  const t = Math.min(1, Math.max(0, d / raio));
  return 0.5 * (1 + Math.cos(Math.PI * t)); // 1→0 suave
}

/** Campo de deslocamento propagado pela malha: cada landmark recebe o vetor (dx,dy) da âncora
 *  atenuado pelo meshFalloff da sua distância geodésica. Retorna novos landmarks (não muta).
 *  raio em unidades de distância geodésica (mesma escala normalizada dos landmarks x,y).
 *  Preserva z. Vetores de várias âncoras somam (superposição). */
export function propagateDragOverMesh(
  lms: Landmarks,
  anchors: Array<{ index: number; dx: number; dy: number; raio: number }>,
  adj?: Map<number, Array<[number, number]>>,
): Landmarks {
  if (anchors.length === 0) return lms;
  const A = adj ?? buildAdjacency(lms);
  const out = lms.map((p) => ({ ...p }));
  for (const a of anchors) {
    const dmap = geodesicDistances(a.index, A, a.raio);
    for (const [node, d] of dmap) {
      const w = meshFalloff(d, a.raio);
      if (w === 0) continue;
      out[node].x += a.dx * w;
      out[node].y += a.dy * w;
    }
  }
  return out;
}
