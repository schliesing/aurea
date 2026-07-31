// Converte o PLANO de um modo (harmonização/realce) numa PRÉVIA visível: uma lista de
// GeometricEdits (push) que o pipeline de warp já sabe aplicar (displacementAt /
// applyFieldToLandmarks). Aditivo e PURO — 2026-07. Sem isto, escolher um modo não mexia na foto.
//
// Cada métrica fora da faixa vira um empurrão na região anatômica correspondente, na direção
// harmônica (DIRECTION_BY_REGION), com magnitude proporcional ao |deltaRelativo| do plano.
// Métrica dentro da faixa (dentroDaFaixa) não gera edit. Modo 2 herda o mesmo mapeamento — a
// diferença (ir além da faixa) já vem embutida nos deltas maiores que o planoRealce produz.

import type { GeometricEdit, Landmarks } from "../../types";
import type { CorrecaoMetrica } from "../suggest/alignment";
import { toPx } from "../geometry/vec";
import {
  ALAR_DIR, ALAR_ESQ, BOCA_CANTO_DIR, BOCA_CANTO_ESQ, LABIO_SUP_CENTRO, LABIO_INF_CENTRO,
  OLHO_DIR_CANTO_INT, OLHO_ESQ_CANTO_INT, POGONIO,
  MANDIBULA_ANGULO_DIR, MANDIBULA_ANGULO_ESQ,
} from "../../data/face-landmarks";

/** Fração do menor lado da imagem usada como deslocamento por unidade de deltaRelativo.
 *  Conservadora — um delta de 10% gera ~1.2% de deslocamento, visível mas plausível. */
const GANHO = 0.12;
/** Raio normalizado (fração da largura) da influência de cada empurrão. Amplo de propósito:
 *  a prévia deve mover uma REGIÃO coesa do rosto, não um ponto isolado. */
const RAIO = 0.28;
/** Piso: correções abaixo disto (em |deltaRelativo|) não geram edit perceptível. */
const PISO_DELTA = 0.01;

function anchorPx(lms: Landmarks, i: number, w: number, h: number) {
  return toPx(lms[i], w, h);
}

/**
 * Gera os edits de prévia a partir das correções do plano.
 * @param correcoes CorrecaoMetrica[] do PlanoAlinhamento/PlanoRealce.
 * @param lms landmarks detectados. @param w,h dimensões da imagem em px.
 * @param idPrefix prefixo dos ids gerados (default "morph").
 */
export function morphEditsFromPlano(
  correcoes: CorrecaoMetrica[],
  lms: Landmarks,
  w: number,
  h: number,
  idPrefix = "morph",
): GeometricEdit[] {
  const edits: GeometricEdit[] = [];
  const minLado = Math.min(w, h);
  let n = 0;
  const push = (cx: number, cy: number, dx: number, dy: number, regiao: string, regiaoId: string) => {
    edits.push({
      id: `${idPrefix}-${n++}`, type: "push",
      cx: cx / w, cy: cy / h,           // normalizado [0..1] como o resto do editor
      dx: dx / w, dy: dy / h,
      radius: RAIO, regiao, regiaoId, group: idPrefix,
    });
  };

  for (const c of correcoes) {
    if (c.dentroDaFaixa) continue;
    const mag = Math.abs(c.deltaRelativo);
    if (mag < PISO_DELTA) continue;
    const desloc = GANHO * mag * minLado; // px
    const cresce = c.direcao === "aumentar";

    switch (c.metrica) {
      case "narizLarguraRatio": {
        // largura do nariz: empurra as duas asas para FORA (aumentar) ou para DENTRO (reduzir)
        const dir = anchorPx(lms, ALAR_DIR, w, h);
        const esq = anchorPx(lms, ALAR_ESQ, w, h);
        const s = cresce ? 1 : -1;
        push(dir.x, dir.y, -s * desloc, 0, "Base alar (dir)", "nasal-dorso");
        push(esq.x, esq.y, +s * desloc, 0, "Base alar (esq)", "nasal-dorso");
        break;
      }
      case "bocaLarguraRatio": {
        const dir = anchorPx(lms, BOCA_CANTO_DIR, w, h);
        const esq = anchorPx(lms, BOCA_CANTO_ESQ, w, h);
        const s = cresce ? 1 : -1;
        push(dir.x, dir.y, -s * desloc, 0, "Canto da boca (dir)", "labios");
        push(esq.x, esq.y, +s * desloc, 0, "Canto da boca (esq)", "labios");
        break;
      }
      case "bocaAlturaRatio": {
        const sup = anchorPx(lms, LABIO_SUP_CENTRO, w, h);
        const inf = anchorPx(lms, LABIO_INF_CENTRO, w, h);
        const s = cresce ? 1 : -1;
        push(sup.x, sup.y, 0, -s * desloc, "Lábio superior", "labios");
        push(inf.x, inf.y, 0, +s * desloc, "Lábio inferior", "labios");
        break;
      }
      case "mentoProjRatio": {
        const m = anchorPx(lms, POGONIO, w, h);
        const s = cresce ? 1 : -1;
        push(m.x, m.y, 0, +s * desloc, "Projeção do mento", "mento");
        break;
      }
      case "mandibulaAfil": {
        // mandibulaAfil = bigonial/bizigomático. Convenção única: AUMENTAR a métrica = mandíbula
        // mais larga → ângulos para FORA; REDUZIR = afilar → para DENTRO.
        // Lado direito tem x<0.5 (foto não espelhada): "para fora" = −x; lado esquerdo "para fora" = +x.
        const dir = anchorPx(lms, MANDIBULA_ANGULO_DIR, w, h);
        const esq = anchorPx(lms, MANDIBULA_ANGULO_ESQ, w, h);
        const s = cresce ? 1 : -1; // cresce (alargar) → para fora; !cresce (afilar) → para dentro
        push(dir.x, dir.y, -s * desloc, 0, "Ângulo mandibular (dir)", "mandibula");
        push(esq.x, esq.y, +s * desloc, 0, "Ângulo mandibular (esq)", "mandibula");
        break;
      }
      case "olhoLarguraRatio": {
        // olhos maiores: empurra endocanto/exocanto levemente; magnitude minúscula (zona de risco)
        const dir = anchorPx(lms, OLHO_DIR_CANTO_INT, w, h);
        const esq = anchorPx(lms, OLHO_ESQ_CANTO_INT, w, h);
        const s = cresce ? 1 : -1;
        push(dir.x, dir.y, -s * desloc * 0.5, 0, "Olho (dir)", "periorbital");
        push(esq.x, esq.y, +s * desloc * 0.5, 0, "Olho (esq)", "periorbital");
        break;
      }
      case "intercantalRatio": {
        // distância entre os olhos: move endocantos. também periorbital, magnitude reduzida.
        const dir = anchorPx(lms, OLHO_DIR_CANTO_INT, w, h);
        const esq = anchorPx(lms, OLHO_ESQ_CANTO_INT, w, h);
        const s = cresce ? 1 : -1;
        push(dir.x, dir.y, +s * desloc * 0.5, 0, "Endocanto (dir)", "periorbital");
        push(esq.x, esq.y, -s * desloc * 0.5, 0, "Endocanto (esq)", "periorbital");
        break;
      }
      default:
        break;
    }
  }
  return edits;
}
