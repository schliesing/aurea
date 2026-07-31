// Helpers de geometria 2D. Landmarks vêm normalizados [0..1]; para distâncias e
// ângulos corretos é preciso desnormalizar pela proporção da imagem (aspect ratio),
// senão um rosto em foto 3:4 mede ângulos errados.

import type { DeltaFaixa, Landmark, Landmarks } from "../../types";

export interface Pt2 {
  x: number;
  y: number;
}

/** Converte landmark normalizado para pixels da imagem. */
export function toPx(l: Landmark, w: number, h: number): Pt2 {
  return { x: l.x * w, y: l.y * h };
}

export function dist(a: Pt2, b: Pt2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Distância em pixels entre dois landmarks (por índice). */
export function distPx(lms: Landmarks, i: number, j: number, w: number, h: number): number {
  return dist(toPx(lms[i], w, h), toPx(lms[j], w, h));
}

export function mid(a: Pt2, b: Pt2): Pt2 {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** Ângulo (graus) do vértice `b` no triângulo a-b-c. */
export function angleAt(a: Pt2, b: Pt2, c: Pt2): number {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const dot = v1x * v2x + v1y * v2y;
  const m1 = Math.hypot(v1x, v1y);
  const m2 = Math.hypot(v2x, v2y);
  if (m1 === 0 || m2 === 0) return NaN;
  const cos = Math.min(1, Math.max(-1, dot / (m1 * m2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

/** Distância perpendicular (com sinal) do ponto `p` à reta a→b.
 *  Sinal: positivo = `p` à direita do vetor a→b. */
export function signedDistToLine(p: Pt2, a: Pt2, b: Pt2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return NaN;
  return ((p.x - a.x) * dy - (p.y - a.y) * dx) / len;
}

/** Desvio (direção + magnitude) de um valor à sua faixa de referência [min,max].
 *  Reportado SEMPRE por métrica — nunca somado/normalizado num escore (anti beauty-score). */
export function deltaFaixa(valor: number, min: number, max: number): DeltaFaixa {
  if (!Number.isFinite(valor)) return { dir: "dentro", mag: 0 };
  if (valor < min) return { dir: "abaixo", mag: min - valor };
  if (valor > max) return { dir: "acima", mag: valor - max };
  return { dir: "dentro", mag: 0 };
}

/** Reflete o ponto `p` sobre a reta a→b (espelho bilateral em torno do eixo médio). */
export function reflectAcrossAxis(p: Pt2, a: Pt2, b: Pt2): Pt2 {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return { x: p.x, y: p.y };
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
  const projx = a.x + t * dx;
  const projy = a.y + t * dy;
  return { x: 2 * projx - p.x, y: 2 * projy - p.y };
}

/** Classifica um valor contra uma faixa ideal [min,max], com tolerância de "atenção". */
export function statusFaixa(
  valor: number,
  min: number,
  max: number,
  margem = 0.5,
): "ideal" | "atencao" | "fora" {
  if (valor >= min && valor <= max) return "ideal";
  const span = (max - min) * margem;
  if (valor >= min - span && valor <= max + span) return "atencao";
  return "fora";
}
