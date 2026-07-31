// Campo de deformação: soma das contribuições de cada edição (push/inflar/girar),
// com falloff cosseno suave. Usado tanto para deslocar a malha-grade da imagem (WebGL)
// quanto para recalcular onde os landmarks foram parar (métricas ao vivo).
// As edições já chegam com o delta DENTRO do limite da região (ver clamps.ts).

import type { Landmarks, WarpEdit } from "../../types";
import { anisotropicFalloff } from "./field-realism";
import { meshdragWeightAt } from "./meshdrag";

/** Peso cosseno: 1 no centro → 0 na borda do raio. */
export function falloff(dist: number, radius: number): number {
  if (radius <= 0) return 0;
  const t = Math.min(1, Math.max(0, dist / radius));
  return 0.5 * (1 + Math.cos(Math.PI * t));
}

/** Pincel "Esticar" (POC 2026-07-06). A região de influência é uma ELIPSE: ESTREITA na
 *  direção do arraste (raio curto = radius*STRETCH_SHORT) e LARGA ao longo da ruga
 *  (perpendicular ao arraste), STRETCH_ASPECT× mais permissiva. Assim puxar ATRAVESSANDO a
 *  dobra "estica o pano" ao longo da linha da ruga, como pele/tecido real. Reutiliza o
 *  falloff anisotrópico já testado (field-realism.ts). */
export const STRETCH_SHORT = 0.55;
export const STRETCH_ASPECT = 3.1;

export interface RegionCentroid {
  id: string;
  x: number;
  y: number;
}

/** Máscara por região: 1 dentro da própria região clínica, decai ao cruzar a fronteira
 *  anatômica (meio do caminho até o centroide da região vizinha) → 0 já dentro da vizinha.
 *  Impede o warp de "vazar" para feições próximas. Só atua quando há regiaoId + centroids. */
export function regionGate(x: number, y: number, regiaoId: string, centroids: RegionCentroid[]): number {
  const own = centroids.find((c) => c.id === regiaoId);
  if (!own) return 1;
  const dOwn = Math.hypot(own.x - x, own.y - y);
  let dOther = Infinity;
  for (const c of centroids) {
    if (c.id === regiaoId) continue;
    const d = Math.hypot(c.x - x, c.y - y);
    if (d < dOther) dOther = d;
  }
  if (!isFinite(dOther) || dOwn + dOther === 0) return 1;
  const t = (dOther - dOwn) / (dOther + dOwn); // >0 = mais perto da própria região
  return Math.min(1, Math.max(0, 0.5 + t));
}

/** Deslocamento total (normalizado) no ponto (x,y). Com `centroids`, aplica a máscara por
 *  região (gating) às edições que declaram `regiaoId` — sem isso, comportamento idêntico. */
export function displacementAt(
  edits: WarpEdit[],
  x: number,
  y: number,
  centroids?: RegionCentroid[],
): { dx: number; dy: number } {
  let dx = 0;
  let dy = 0;
  for (const e of edits) {
    if (e.type === "smooth") continue; // suavização é textura/pixel — não desloca a malha
    const vx = x - e.cx;
    const vy = y - e.cy;

    // "Abrandar" (restore): atenua o deslocamento ACUMULADO ATÉ AQUI na pilha (semântica
    // sequencial, como o Reconstruct do Photoshop) — edições posteriores não são afetadas.
    if (e.type === "restore") {
      const f = 1 - (e.scale ?? 0) * falloff(Math.hypot(vx, vy), e.radius);
      dx *= f;
      dy *= f;
      continue;
    }

    // Arrasto propagado pela malha: peso geodésico denso (ver meshdrag.ts). Sem gating por
    // região — a propagação geodésica JÁ respeita a anatomia (e o regionGate criaria vinco).
    if (e.type === "meshdrag") {
      const w = meshdragWeightAt(e.anchorIndex ?? 0, e.radius, x, y);
      dx += (e.dx ?? 0) * w;
      dy += (e.dy ?? 0) * w;
      continue;
    }

    // "Esticar": falloff ANISOTRÓPICO. Tratado ANTES do falloff isotrópico porque a região
    // se estende além de `radius` no eixo da ruga (o pré-corte isotrópico cortaria a elongação).
    if (e.type === "stretch") {
      const ex = e.dx ?? 0;
      const ey = e.dy ?? 0;
      const mag = Math.hypot(ex, ey);
      if (mag < 1e-6) continue; // sem arraste ainda → sem direção → sem efeito
      // eixo LONGO da elipse = direção da ruga = perpendicular ao arraste (assumida).
      const wrinkleX = -ey / mag;
      const wrinkleY = ex / mag;
      let ws = anisotropicFalloff(vx, vy, e.radius * STRETCH_SHORT, wrinkleX, wrinkleY, STRETCH_ASPECT);
      if (ws === 0) continue;
      if (centroids && e.regiaoId) ws *= regionGate(x, y, e.regiaoId, centroids);
      dx += ex * ws;
      dy += ey * ws;
      continue;
    }

    const d = Math.hypot(vx, vy);
    let w = falloff(d, e.radius);
    if (w === 0) continue;
    if (centroids && e.regiaoId) w *= regionGate(x, y, e.regiaoId, centroids);
    if (w === 0) continue;
    if (e.type === "push") {
      dx += (e.dx ?? 0) * w;
      dy += (e.dy ?? 0) * w;
    } else if (e.type === "inflate") {
      const s = (e.scale ?? 0) * w;
      dx += vx * s;
      dy += vy * s;
    } else if (e.type === "twirl") {
      const a = (e.angle ?? 0) * w;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const rx = vx * ca - vy * sa;
      const ry = vx * sa + vy * ca;
      dx += rx - vx;
      dy += ry - vy;
    }
  }
  return { dx, dy };
}

/** Aplica o campo aos landmarks (x,y) — z preservado. Para métricas ao vivo. */
export function applyFieldToLandmarks(lms: Landmarks, edits: WarpEdit[], centroids?: RegionCentroid[]): Landmarks {
  if (edits.length === 0) return lms;
  return lms.map((l) => {
    const { dx, dy } = displacementAt(edits, l.x, l.y, centroids);
    return { x: l.x + dx, y: l.y + dy, z: l.z };
  });
}
