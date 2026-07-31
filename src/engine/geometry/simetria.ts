// Simetria facial frontal. Eixo médio = regressão PCA dos pontos centrais (robusto a leve
// inclinação/roll). Para cada par anatômico esquerdo/direito, mede DOIS resíduos sobre o eixo:
//  • horizontal (perpendicular ao eixo) — o resíduo de reflexão clássico (campo `desvioPct`);
//  • vertical/canting (ao longo do eixo) — captura um lado mais ALTO que o outro (olho/comissura/
//    sobrancelha), que o resíduo perpendicular sozinho NÃO enxerga (era um ponto cego real: um
//    olho 8% mais alto pontuava 0%). Ver tests/simetria-vertical.test.ts.
// Guardrail: assimetria leve (≤3%) é NORMAL — não sugerir conduta; só a partir de moderada.
//
// COMPATIBILIDADE: `globalPct` e `status` seguem definidos EXATAMENTE como antes (só o resíduo
// horizontal), para não alterar o comportamento já validado do painel/laudo. Os campos novos
// (`cantingPct`, `combinedPct`, `statusCombinado`, e `ParSimetria.cantingPct`) são ADITIVOS —
// um consumidor pode migrar para `statusCombinado`/`combinedPct` quando quiser a leitura 2D
// completa, sem quebrar nada hoje.

import type { Landmarks, ScaleInfo, SimetriaResult } from "../../types";
import {
  GLABELA,
  NASION,
  SUBNASALE,
  MENTON,
  POGONIO,
  PRONASALE,
  LABIO_SUP_CENTRO,
  LABIO_INF_CENTRO,
  FACE_DIR,
  FACE_ESQ,
} from "../../data/face-landmarks";
import { toPx, dist, signedDistToLine, type Pt2 } from "./vec";

// pares anatômicos (direito, esquerdo) + nome
const PARES: Array<[number, number, string]> = [
  [33, 263, "cantos externos dos olhos"],
  [133, 362, "cantos internos dos olhos"],
  [129, 358, "asas do nariz"],
  [61, 291, "comissuras labiais"],
  [116, 345, "zigomáticos"],
  [234, 454, "contorno (têmporas)"],
  [105, 334, "sobrancelhas"],
];

// pontos da linha média p/ regressão do eixo (robusto a nariz/queixo desviado)
const MIDLINE = [GLABELA, NASION, PRONASALE, SUBNASALE, LABIO_SUP_CENTRO, LABIO_INF_CENTRO, POGONIO, MENTON];

/** Eixo de simetria por regressão (PCA) dos pontos de linha média → reta {a,b} (em px). */
export function midlineAxis(lms: Landmarks, w: number, h: number): { a: Pt2; b: Pt2 } {
  const pts = MIDLINE.map((i) => toPx(lms[i], w, h));
  const n = pts.length;
  const mx = pts.reduce((s, p) => s + p.x, 0) / n;
  const my = pts.reduce((s, p) => s + p.y, 0) / n;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const p of pts) {
    sxx += (p.x - mx) ** 2;
    syy += (p.y - my) ** 2;
    sxy += (p.x - mx) * (p.y - my);
  }
  // ângulo do eixo principal (autovetor dominante da covariância 2x2)
  const theta = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const dx = Math.cos(theta);
  const dy = Math.sin(theta);
  return { a: { x: mx, y: my }, b: { x: mx + dx * 100, y: my + dy * 100 } };
}

/** Vetor unitário ao longo do eixo médio (a→b). Direção do "para cima/para baixo" do rosto. */
function axisUnit(a: Pt2, b: Pt2): Pt2 {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const L = Math.hypot(vx, vy) || 1;
  return { x: vx / L, y: vy / L };
}

export function computeSimetria(
  lms: Landmarks,
  w: number,
  h: number,
  scale: ScaleInfo,
): SimetriaResult {
  const { a, b } = midlineAxis(lms, w, h);
  const u = axisUnit(a, b);
  const faceWidth = dist(toPx(lms[FACE_DIR], w, h), toPx(lms[FACE_ESQ], w, h)) || 1;

  const pares = PARES.map(([ri, li, nome]) => {
    const pR = toPx(lms[ri], w, h);
    const pL = toPx(lms[li], w, h);
    const dR = signedDistToLine(pR, a, b);
    const dL = signedDistToLine(pL, a, b);
    // horizontal (perpendicular ao eixo) — IDÊNTICO ao comportamento anterior
    const desvioPct = (Math.abs(dR + dL) / faceWidth) * 100;
    // vertical/canting (ao longo do eixo): diferença de posição projetada em u entre os lados.
    // A reflexão preserva a coordenada ao longo do eixo, então basta a projeção direta de pR e pL.
    const projR = pR.x * u.x + pR.y * u.y;
    const projL = pL.x * u.x + pL.y * u.y;
    const cantingPct = (Math.abs(projL - projR) / faceWidth) * 100;
    return { nome, desvioPct, cantingPct };
  });

  // globalPct = média do resíduo HORIZONTAL (inalterado — compatibilidade)
  const globalPct = pares.reduce((s, p) => s + p.desvioPct, 0) / pares.length;
  // cantingPct global = média do resíduo VERTICAL (novo)
  const cantingPct = pares.reduce((s, p) => s + (p.cantingPct ?? 0), 0) / pares.length;
  // combinedPct = média do resíduo 2D completo por par (novo) — a assimetria "de verdade"
  const combinedPct =
    pares.reduce((s, p) => s + Math.hypot(p.desvioPct, p.cantingPct ?? 0), 0) / pares.length;

  // desvio do mento contra o eixo SUPERIOR (glabela→subnasal), não o eixo completo
  const desvioMentoMm =
    Math.abs(signedDistToLine(toPx(lms[MENTON], w, h), toPx(lms[GLABELA], w, h), toPx(lms[SUBNASALE], w, h))) *
    scale.mmPerPx;

  // status HORIZONTAL (inalterado — mesmas faixas 3/6 sobre globalPct)
  let status: SimetriaResult["status"] = "ideal";
  if (globalPct > 3) status = "atencao";
  if (globalPct > 6) status = "fora";

  // statusCombinado (novo, aditivo): mesmas faixas aplicadas ao resíduo 2D — captura o canting.
  let statusCombinado: SimetriaResult["status"] = "ideal";
  if (combinedPct > 3) statusCombinado = "atencao";
  if (combinedPct > 6) statusCombinado = "fora";

  // `nota` — INALTERADO: mesma lógica e mesmos textos de antes, derivados de `status`
  // (resíduo horizontal). Campo existente consumido pela UI/laudo/sugestões; não muda.
  const nota =
    status === "ideal"
      ? "Assimetria dentro da variação normal (leve assimetria é esperada em todo rosto)."
      : status === "atencao"
        ? "Assimetria moderada — avaliar se é percebida e relevante para o paciente."
        : "Assimetria acentuada — investigar causa (esquelética x tecido mole) na avaliação clínica.";

  // `notaCombinada` — NOVO/ADITIVO: só preenchida quando o componente VERTICAL (canting)
  // eleva a leitura 2D acima do que o horizontal sozinho indicaria. Consumidor opta por usar.
  const notaCombinada =
    status !== statusCombinado
      ? "Assimetria com componente VERTICAL (um lado mais alto que o outro) — avaliar altura de olhos/sobrancelhas/comissuras na consulta."
      : undefined;

  return { globalPct, cantingPct, combinedPct, desvioMentoMm, pares, status, statusCombinado, nota, notaCombinada };
}
