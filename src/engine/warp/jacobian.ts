// Anti-dobra de malha (anti-flip). O warp é um campo de deslocamento somado; quando o
// gradiente fica grande demais a malha-grade DOBRA sobre si mesma (o determinante do
// jacobiano de T(x,y)=(x+dx, y+dy) fica ≤ 0) e a foto "vira do avesso". Aqui medimos esse
// determinante e reduzimos a magnitude da edição até ele ficar acima de um piso seguro —
// garantindo deformação plausível, nunca grotesca/invertida. (Auditoria clínica.)

import type { GeometricEdit, WarpEdit } from "../../types";
import { displacementAt } from "./field";

/** Piso do determinante jacobiano. <0 = malha dobrada; perto de 0 = quase dobrando.
 *  0.35 mantém deformação útil sem permitir o "vira do avesso". */
export const J_MIN = 0.35;

/** Determinante do jacobiano de T em (x,y) por diferenças centrais. 1 = sem deformação. */
export function jacobianDet(edits: WarpEdit[], x: number, y: number, h = 1e-3): number {
  const xp = displacementAt(edits, x + h, y);
  const xm = displacementAt(edits, x - h, y);
  const yp = displacementAt(edits, x, y + h);
  const ym = displacementAt(edits, x, y - h);
  const a = 1 + (xp.dx - xm.dx) / (2 * h); // ∂Tx/∂x
  const b = (yp.dx - ym.dx) / (2 * h); // ∂Tx/∂y
  const c = (xp.dy - xm.dy) / (2 * h); // ∂Ty/∂x
  const d = 1 + (yp.dy - ym.dy) / (2 * h); // ∂Ty/∂y
  return a * d - b * c;
}

/** Amostra um disco ao redor de cada centro de edição e devolve o MENOR determinante.
 *  É onde o gradiente é mais forte — se não dobra aqui, não dobra em lugar nenhum. */
export function minJacobian(edits: WarpEdit[], rings = 3, spokes = 8): number {
  // amostra só ao redor de edições GEOMÉTRICAS — suavização (pixel) não desloca a malha,
  // então não tem "centro" cujo entorno precise ser verificado contra dobra.
  const geo = edits.filter((e): e is GeometricEdit => e.type !== "smooth");
  if (geo.length === 0) return 1;
  let min = Infinity;
  for (const e of geo) {
    // o centro e anéis concêntricos até a borda do raio (onde o falloff é mais íngreme)
    const det0 = jacobianDet(edits, e.cx, e.cy);
    if (det0 < min) min = det0;
    for (let r = 1; r <= rings; r++) {
      const rad = (e.radius * r) / rings;
      for (let s = 0; s < spokes; s++) {
        const ang = (2 * Math.PI * s) / spokes;
        const det = jacobianDet(edits, e.cx + rad * Math.cos(ang), e.cy + rad * Math.sin(ang));
        if (det < min) min = det;
      }
    }
  }
  return min;
}

/** Escala a intensidade de uma edição (push/inflar/girar) por um fator [0..1]. Suavização
 *  não é geométrica — nunca passa por aqui (nunca chega a `safeEdit`), mas o passthrough
 *  existe pra satisfazer o tipo união com segurança em tempo de execução. Genérico em T
 *  pra devolver o subtipo exato de entrada (GeometricEdit entra, GeometricEdit sai). */
export function scaleEdit<T extends WarpEdit>(e: T, s: number): T {
  if (e.type === "smooth") return e;
  // push/stretch/meshdrag usam dx/dy — escalam igual (diferem só no falloff, não na magnitude).
  if (e.type === "push" || e.type === "stretch" || e.type === "meshdrag")
    return { ...e, dx: (e.dx ?? 0) * s, dy: (e.dy ?? 0) * s } as T;
  // inflate e restore guardam a força em `scale`.
  if (e.type === "inflate" || e.type === "restore") return { ...e, scale: (e.scale ?? 0) * s } as T;
  return { ...e, angle: (e.angle ?? 0) * s } as T;
}

/** Devolve a edição candidata possivelmente reduzida para que, somada às já existentes,
 *  a malha NÃO dobre (min determinante ≥ J_MIN). Busca binária no fator de escala. */
export function safeEdit<T extends WarpEdit>(committed: WarpEdit[], candidate: T): T {
  if (minJacobian([...committed, candidate]) >= J_MIN) return candidate;
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    const test = minJacobian([...committed, scaleEdit(candidate, mid)]);
    if (test >= J_MIN) lo = mid;
    else hi = mid;
  }
  return scaleEdit(candidate, lo);
}

/** true se o conjunto de edições mantém a malha íntegra (sem dobra). */
export function isSafe(edits: WarpEdit[]): boolean {
  return minJacobian(edits) >= J_MIN;
}
