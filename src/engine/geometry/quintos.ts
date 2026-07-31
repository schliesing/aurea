// Quintos faciais (horizontal). Cânone neoclássico: a largura da face = 5 larguras de olho.
//  1: borda direita → exocanto direito
//  2: exocanto direito → endocanto direito   (largura do olho direito)
//  3: endocanto direito → endocanto esquerdo (distância intercantal interna)
//  4: endocanto esquerdo → exocanto esquerdo (largura do olho esquerdo)
//  5: exocanto esquerdo → borda esquerda
// Cada quinto deve ~igualar a largura de um olho. Mede componente HORIZONTAL (x em px).

import type { Etnia, Landmarks, QuintosResult, SexoBiologico } from "../../types";
import {
  FACE_DIR,
  FACE_ESQ,
  OLHO_DIR_CANTO_EXT,
  OLHO_DIR_CANTO_INT,
  OLHO_ESQ_CANTO_INT,
  OLHO_ESQ_CANTO_EXT,
  ALAR_DIR,
  ALAR_ESQ,
} from "../../data/face-landmarks";
import { faixaFrontal } from "../../data/ethnicity-norms";

const px = (lms: Landmarks, i: number, w: number) => lms[i].x * w;

export function computeQuintos(
  lms: Landmarks,
  w: number,
  sexo: SexoBiologico = "outro",
  etnia: Etnia = "nao_informado",
): QuintosResult {
  const xs = {
    faceDir: px(lms, FACE_DIR, w),
    exoDir: px(lms, OLHO_DIR_CANTO_EXT, w),
    endoDir: px(lms, OLHO_DIR_CANTO_INT, w),
    endoEsq: px(lms, OLHO_ESQ_CANTO_INT, w),
    exoEsq: px(lms, OLHO_ESQ_CANTO_EXT, w),
    faceEsq: px(lms, FACE_ESQ, w),
    alarDir: px(lms, ALAR_DIR, w),
    alarEsq: px(lms, ALAR_ESQ, w),
  };

  const q1 = Math.abs(xs.exoDir - xs.faceDir);
  const q2 = Math.abs(xs.endoDir - xs.exoDir);
  const q3 = Math.abs(xs.endoEsq - xs.endoDir);
  const q4 = Math.abs(xs.exoEsq - xs.endoEsq);
  const q5 = Math.abs(xs.faceEsq - xs.exoEsq);

  const larguras: QuintosResult["largurasPx"] = [q1, q2, q3, q4, q5];
  const larguraFacePx = Math.abs(xs.faceEsq - xs.faceDir);
  const larguraOlhoMediaPx = (q2 + q4) / 2;
  const ratioFifth = larguraOlhoMediaPx > 0 ? larguraFacePx / (5 * larguraOlhoMediaPx) : NaN;
  const alarPx = Math.abs(xs.alarEsq - xs.alarDir);
  const ratioAlar = q3 > 0 ? alarPx / q3 : NaN;

  // faixas por sexo×etnia (a base alar varia bastante — alargamos para não rotular variação normal)
  const ff = faixaFrontal("fifths", sexo, etnia);
  const fa = faixaFrontal("alar", sexo, etnia);
  const inIdeal = (r: number, f: typeof ff) => r >= f.idealMin && r <= f.idealMax;
  const inAtencao = (r: number, f: typeof ff) => r >= f.atencaoMin && r <= f.atencaoMax;
  let status: QuintosResult["status"] = "ideal";
  if (!inIdeal(ratioFifth, ff) || !inIdeal(ratioAlar, fa)) status = "atencao";
  if (!inAtencao(ratioFifth, ff) || !inAtencao(ratioAlar, fa)) status = "fora";

  const nota =
    status === "ideal"
      ? "Largura facial equilibrada em cinco quintos; base alar dentro da faixa de referência."
      : ratioAlar > fa.idealMax
        ? "Base do nariz mais larga que a faixa de referência (variação pode ser normal — confirmar)."
        : "Quintos faciais fora da faixa de referência neoclássica.";

  return { largurasPx: larguras, larguraFacePx, larguraOlhoMediaPx, ratioFifth, ratioAlar, status, fonte: fa.fonte, nota };
}
