// Máscara de EXCLUSÃO para o pincel de suavizar (proteção por construção): olho, lábio e
// sobrancelha NUNCA são borrados — cílio/vermelhão do lábio/pelo da sobrancelha são feição,
// não textura de pele; suavizá-los dá aparência "photoshopada" que desqualifica um laudo.
//
// Puro geométrico (SEM DOM) — opera nas posições normalizadas [0..1] dos landmarks, mesma
// convenção do resto do engine (x = x/largura, y = y/altura). Testável em Node (vitest).
//
// Os contornos do MediaPipe (FACEMESH.leftEye/rightEye/lips/leftBrow/rightBrow) vêm como
// listas de ARESTAS [a,b] fora de ordem — aqui elas são encadeadas num anel ORDENADO de
// índices e depois usadas em point-in-polygon (ray casting). Uma pequena dilatação a partir
// do centroide protege também a BORDA (cílio fica logo FORA do contorno estrito do olho).

import type { Landmarks } from "../../types";
import { FACEMESH, type Edge } from "../../data/facemesh-connections";

export interface Pt {
  x: number;
  y: number;
}

/**
 * Encadeia uma lista de arestas [a,b] num anel ORDENADO de índices de landmark.
 * As arestas de um contorno FACEMESH formam um ciclo fechado, mas vêm fora de ordem e
 * podem ter orientação mista ([a,b] ou [b,a]); aqui construímos a adjacência e caminhamos
 * de um nó ao próximo por arestas ainda não usadas até fechar o ciclo. Se o contorno estiver
 * quebrado (não-fechado), devolve o caminho parcial encontrado (nunca entra em loop infinito).
 */
export function edgesToRing(edges: Edge[]): number[] {
  if (edges.length === 0) return [];
  const adj = new Map<number, number[]>();
  const add = (a: number, b: number) => {
    const l = adj.get(a);
    if (l) l.push(b);
    else adj.set(a, [b]);
  };
  for (const [a, b] of edges) {
    add(a, b);
    add(b, a); // não-direcionado: o ciclo pode ser percorrido em qualquer sentido
  }

  const start = edges[0][0];
  const ring: number[] = [start];
  const usedEdge = new Set<string>();
  const edgeKey = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);

  let current = start;
  // no máximo edges.length passos: cada aresta é consumida no máx. 1×
  for (let step = 0; step < edges.length; step++) {
    const neighbors = adj.get(current);
    if (!neighbors) break;
    let next = -1;
    for (const n of neighbors) {
      if (!usedEdge.has(edgeKey(current, n))) {
        next = n;
        break;
      }
    }
    if (next === -1) break; // sem aresta nova a partir daqui → fim do caminho
    usedEdge.add(edgeKey(current, next));
    if (next === start) break; // ciclo fechado
    ring.push(next);
    current = next;
  }
  return ring;
}

/** Centroide (média x,y) dos landmarks de um anel de índices. */
function ringCentroid(ring: number[], lms: Landmarks): Pt {
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (const i of ring) {
    const l = lms[i];
    if (l) {
      sx += l.x;
      sy += l.y;
      n++;
    }
  }
  return n ? { x: sx / n, y: sy / n } : { x: 0.5, y: 0.5 };
}

/**
 * Constrói o polígono de EXCLUSÃO (posições [0..1]) de um anel de índices, dilatado
 * `expand` (fração) a partir do próprio centroide — empurra cada vértice pra FORA para
 * cobrir a borda da feição (cílio/vermelhão/pelo da sobrancelha), não só o interior estrito.
 * Índices ausentes na fixture de landmarks são ignorados (nunca quebra).
 */
export function ringPolygon(ring: number[], lms: Landmarks, expand: number): Pt[] {
  const c = ringCentroid(ring, lms);
  const poly: Pt[] = [];
  for (const i of ring) {
    const l = lms[i];
    if (!l) continue;
    poly.push({ x: c.x + (l.x - c.x) * (1 + expand), y: c.y + (l.y - c.y) * (1 + expand) });
  }
  return poly;
}

/** Point-in-polygon por ray casting (par/ímpar). Polígono como lista de vértices [0..1]. */
export function pointInPolygon(x: number, y: number, poly: Pt[]): boolean {
  let inside = false;
  const n = poly.length;
  if (n < 3) return false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    // aresta cruza a horizontal em y? então testa a interseção em x
    const intersects = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

export interface ExclusionOptions {
  /** protege as sobrancelhas também (default true — pelo da sobrancelha também é feição). */
  includeBrows?: boolean;
  /** dilatação do contorno (fração; default 0.12 ≈ 12%) — protege a borda/cílio. */
  expand?: number;
}

/** Rótulos das zonas cobertas (útil pra teste/depuração). */
export type ExclusionZone = "leftEye" | "rightEye" | "lips" | "leftBrow" | "rightBrow";

/**
 * Constrói os polígonos de exclusão (olhos + lábios [+ sobrancelhas]) para um conjunto de
 * landmarks. Cacheável por foto (os anéis de índices são fixos; só as posições mudam).
 * Fica separado de `isInExclusionZone` para permitir reuso quando muitos pontos são testados
 * em sequência (o pincel testa MILHARES de pixels por dab).
 */
export function buildExclusionZones(lms: Landmarks, opts: ExclusionOptions = {}): Array<{ zone: ExclusionZone; poly: Pt[] }> {
  const expand = opts.expand ?? 0.12;
  const includeBrows = opts.includeBrows ?? true;
  const zones: Array<{ zone: ExclusionZone; edges: Edge[] }> = [
    { zone: "leftEye", edges: FACEMESH.leftEye },
    { zone: "rightEye", edges: FACEMESH.rightEye },
    { zone: "lips", edges: FACEMESH.lips },
  ];
  if (includeBrows) {
    zones.push({ zone: "leftBrow", edges: FACEMESH.leftBrow });
    zones.push({ zone: "rightBrow", edges: FACEMESH.rightBrow });
  }
  return zones.map(({ zone, edges }) => ({ zone, poly: ringPolygon(edgesToRing(edges), lms, expand) }));
}

/**
 * true se (x,y) — normalizado [0..1], mesma convenção dos landmarks — cair DENTRO de
 * qualquer zona de exclusão (olho-esq/olho-dir/lábios [+ sobrancelhas]). Proteção por
 * construção do pincel de suavizar. Para muitos pontos, prefira `buildExclusionZones` 1× +
 * `pointInAnyZone` (evita reconstruir os polígonos por pixel).
 */
export function isInExclusionZone(x: number, y: number, lms: Landmarks, opts?: ExclusionOptions): boolean {
  const zones = buildExclusionZones(lms, opts);
  return pointInAnyZone(x, y, zones);
}

/** true se (x,y) cair em qualquer um dos polígonos já construídos (hot path do pincel). */
export function pointInAnyZone(x: number, y: number, zones: Array<{ poly: Pt[] }>): boolean {
  for (const z of zones) {
    if (pointInPolygon(x, y, z.poly)) return true;
  }
  return false;
}
