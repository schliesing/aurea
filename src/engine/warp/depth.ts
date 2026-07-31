// Profundidade (relevo) via IDW sobre o `z` que o MediaPipe já fornece por landmark.
// Camada ORTOGONAL ao warp geométrico (x,y) — só alimenta o shading 3D do preview
// (WarpCanvas), nunca o campo de deslocamento/clamp/dose. z é ratiométrico (ver types.ts),
// não milímetro absoluto; aqui só interpolamos esse valor pra pontos arbitrários da grade.

import type { Landmarks } from "../../types";

/** Epsilon pequeno: evita divisão por zero quando (x,y) cai exatamente sobre um landmark. */
const EPSILON = 1e-6;

/**
 * Interpola o `z` (profundidade) no ponto (x,y) normalizado [0..1] via inverse-distance-
 * weighting: pega os `k` landmarks mais próximos (distância euclidiana em x,y) e faz a
 * média dos seus `z`, ponderada por `1 / (dist^2 + epsilon)`.
 */
export function interpolateZ(lms: Landmarks, x: number, y: number, k = 8): number {
  if (lms.length === 0) return 0;

  const nearest = lms
    .map((l) => {
      const dx = l.x - x;
      const dy = l.y - y;
      return { z: l.z, distSq: dx * dx + dy * dy };
    })
    .sort((a, b) => a.distSq - b.distSq)
    .slice(0, Math.min(k, lms.length));

  let weightedSum = 0;
  let weightTotal = 0;
  for (const n of nearest) {
    const w = 1 / (n.distSq + EPSILON);
    weightedSum += n.z * w;
    weightTotal += w;
  }
  return weightTotal === 0 ? 0 : weightedSum / weightTotal;
}
