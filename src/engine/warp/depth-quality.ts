// Qualidade / confiança da avaliação de profundidade (aditivo — 2026-07).
//
// O relevo 3D vem de IDW sobre o `z` que o MediaPipe fornece por landmark (depth.ts). Duas
// fraquezas conhecidas e HONESTAS desse esquema, que hoje não são reportadas ao usuário:
//   (1) COBERTURA: onde não há landmark próximo, o IDW extrapola e o z é pouco confiável.
//       A ponta do nariz e as bochechas têm muitos pontos; a testa alta, o pescoço e as
//       têmporas têm poucos — o relevo ali é "inventado" pela média ponderada de vizinhos
//       distantes. Este módulo quantifica isso como uma cobertura 0..1 por ponto/região.
//   (2) PERFIL: o MediaPipe degrada muito fora do frontal; o insightface (landmark_3d_68,
//       já instalado no VPS) dá um z melhor de perfil. `fuseExternalZ` permite MESCLAR esse
//       z externo ao dos landmarks, ponderado por uma confiança — opt-in, sem alterar o
//       caminho frontal padrão quando não é fornecido.
//
// Tudo aqui é aditivo: nenhuma função existente muda. `interpolateZ`/`meanCurvatureGrid`
// seguem idênticos; estes utilitários só ACRESCENTAM um sinal de confiança em cima.

import type { Landmarks } from "../../types";

/**
 * Cobertura local do IDW em (x,y): fração 0..1 baseada em quão PRÓXIMO está o landmark mais
 * próximo, relativa a um raio de referência `r0` (em unidades UV normalizadas). 1 = há landmark
 * praticamente em cima do ponto (interpolação confiável); →0 = o ponto está longe de qualquer
 * landmark (extrapolação, z pouco confiável). Usa decaimento suave (cobertura = r0²/(r0²+d²)).
 */
export function depthCoverageAt(lms: Landmarks, x: number, y: number, r0 = 0.05): number {
  if (lms.length === 0) return 0;
  let minSq = Infinity;
  for (const l of lms) {
    const dx = l.x - x;
    const dy = l.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < minSq) minSq = d2;
  }
  const r2 = r0 * r0;
  return r2 / (r2 + minSq);
}

/** Cobertura média sobre um conjunto de UV (ex.: os sítios de um sulco). */
export function depthCoverageMean(lms: Landmarks, pts: Array<[number, number]>, r0 = 0.05): number {
  if (pts.length === 0) return 0;
  let s = 0;
  for (const [x, y] of pts) s += depthCoverageAt(lms, x, y, r0);
  return s / pts.length;
}

/**
 * Grade de cobertura (N+1)² alinhada a WarpCanvas/CurvatureOverlay. Serve para ponderar a
 * curvatura: um sulco detectado numa zona de baixa cobertura deve valer menos (o relevo ali é
 * menos confiável). Puro, determinístico, sem dependência de serviço externo.
 */
export function depthCoverageGrid(lms: Landmarks, N = 48, r0 = 0.05): Float32Array {
  const size = N + 1;
  const out = new Float32Array(size * size);
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      out[j * size + i] = depthCoverageAt(lms, i / N, j / N, r0);
    }
  }
  return out;
}

/** Um ponto 3D externo (ex.: um dos 68 pontos do insightface landmark_3d_68), em UV [0..1]. */
export interface ExternalZPoint {
  x: number;
  y: number;
  z: number;
}

/**
 * FUSÃO opt-in do z externo (insightface, melhor em perfil) ao z dos landmarks do MediaPipe.
 * Devolve uma CÓPIA dos landmarks com o z ajustado; NÃO muta a entrada. `confExterna` 0..1 é o
 * peso do z externo (ex.: alto em perfil, baixo em frontal onde o MediaPipe já é bom). Para
 * cada landmark, mistura com o ponto externo mais próximo dentro de `raio` (UV); fora do raio,
 * mantém o z original intacto. Sem `externos`/`confExterna=0`, retorna cópia idêntica.
 */
export function fuseExternalZ(
  lms: Landmarks,
  externos: ExternalZPoint[],
  confExterna: number,
  raio = 0.06,
): Landmarks {
  const w = Math.max(0, Math.min(1, confExterna));
  if (w === 0 || externos.length === 0) return lms.map((l) => ({ ...l }));
  const raio2 = raio * raio;
  return lms.map((l) => {
    let bestSq = Infinity;
    let bestZ = l.z;
    for (const e of externos) {
      const dx = e.x - l.x;
      const dy = e.y - l.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestSq) {
        bestSq = d2;
        bestZ = e.z;
      }
    }
    if (bestSq > raio2) return { ...l }; // sem ponto externo próximo → z inalterado
    return { ...l, z: l.z * (1 - w) + bestZ * w };
  });
}
