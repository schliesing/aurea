// Orquestra as métricas geométricas da F1 (escala + terços + quintos).
// Calculado UMA vez por foto e cacheado no store — nunca por frame de render.

import type { Etnia, FacialMetrics, Landmarks, PoseEstimate, SexoBiologico } from "../../types";
import { computeScale } from "./scale";
import { computeTercos } from "./tercos";
import { computeQuintos } from "./quintos";
import { computeSimetria } from "./simetria";

export function computeMetrics(
  lms: Landmarks,
  imageWidth: number,
  imageHeight: number,
  sexo: SexoBiologico = "outro",
  etnia: Etnia = "nao_informado",
  pose?: PoseEstimate, // ADITIVO: quando fornecido, propaga confiança das medidas em mm
): FacialMetrics {
  const scale = computeScale(lms, imageWidth, imageHeight, sexo, etnia, pose);
  // terços e simetria seguem NEUTROS por sexo/etnia; só os quintos (largura/base alar) estratificam.
  const tercos = computeTercos(lms, imageWidth, imageHeight);
  const quintos = computeQuintos(lms, imageWidth, sexo, etnia);
  const simetria = computeSimetria(lms, imageWidth, imageHeight, scale);
  return { scale, tercos, quintos, simetria };
}
