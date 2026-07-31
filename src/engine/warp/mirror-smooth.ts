// Espelhamento da camada de SUAVIZAÇÃO no editor, dependente do modo. Aditivo, 2026-07.
//
// Hoje o `mirrorEdit` do LiquifyEditor só espelha edições GEOMÉTRICAS (push/inflate/twirl); a
// camada de suavização (SmoothStroke) é commitada direto e NÃO é espelhada — comentário no próprio
// editor: "Suavização nunca passa por aqui (não é espelhada)". Este módulo preenche essa lacuna,
// de forma pura e testável: dado um traço de suavização e o eixo médio da face, produz o traço
// HOMÓLOGO contralateral, refletindo cada ponto do caminho pelo mesmo eixo — na MESMA proporção
// estrutural (raio e intensidade são normalizados, logo já proporcionais ao rosto).
//
// DEPENDE DO MODO (pedido explícito): a simetria automática da suavização é a regra no Modo 1
// (harmonização — busca bilateralidade). No Modo 2 (realce) pode ser deliberadamente assimétrica,
// então o espelhamento é OPT-IN. `shouldMirrorSmoothing(modo, forcar)` centraliza essa decisão.

import type { SmoothStroke } from "../../types";
import { reflectAcrossAxis, type Pt2 } from "../geometry/vec";
import type { ModoOperacao } from "../suggest/alignment";

export interface AxisPx {
  a: Pt2;
  b: Pt2;
}

/**
 * Reflete um traço de suavização sobre o eixo médio, gerando o traço homólogo do outro lado.
 * Puro: não muta a entrada. `path` é normalizado [0..1]; converte→px→reflete→normaliza, igual ao
 * que `mirrorEdit` faz com o centro das edições geométricas. Raio e intensidade são preservados
 * (mesma proporção estrutural). O id do traço espelhado é fornecido pelo chamador.
 */
export function mirrorSmoothStroke(
  stroke: SmoothStroke,
  axis: AxisPx,
  w: number,
  h: number,
  newId: string,
): SmoothStroke {
  const path = stroke.path.map((p) => {
    const px: Pt2 = { x: p.x * w, y: p.y * h };
    const r = reflectAcrossAxis(px, axis.a, axis.b);
    return { x: r.x / w, y: r.y / h };
  });
  return {
    ...stroke,
    id: newId,
    path,
  };
}

/** Distância média (px) do traço ao eixo — para não espelhar um traço já sobre a linha média
 *  (evita duplicar suavização no centro, análogo ao guard de 6px das edições geométricas). */
export function distanciaMediaAoEixo(stroke: SmoothStroke, axis: AxisPx, w: number, h: number): number {
  if (stroke.path.length === 0) return 0;
  const dx = axis.b.x - axis.a.x;
  const dy = axis.b.y - axis.a.y;
  const len = Math.hypot(dx, dy) || 1;
  let acc = 0;
  for (const p of stroke.path) {
    const px = p.x * w;
    const py = p.y * h;
    acc += Math.abs((px - axis.a.x) * dy - (py - axis.a.y) * dx) / len;
  }
  return acc / stroke.path.length;
}

/**
 * Decide se a suavização deve ser espelhada, dado o modo de operação.
 *   • Modo 1 (harmonização): true por padrão (bilateralidade é o objetivo).
 *   • Modo 2 (realce): false por padrão (permite assimetria deliberada), a menos que `forcar`.
 * `forcar` reflete a escolha explícita do profissional no wizard/editor (trava de simetria ligada).
 */
export function shouldMirrorSmoothing(modo: ModoOperacao, forcar?: boolean): boolean {
  if (forcar !== undefined) return forcar;
  return modo === "harmonizacao";
}
