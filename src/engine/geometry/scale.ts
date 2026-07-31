// Calibração de escala px→mm via distância intercantal INTERNA (endocanto↔endocanto).
// É a referência facial mais estável entre indivíduos (~31,5 mm em adultos), pouco
// afetada por expressão. ATENÇÃO: cantos INTERNOS (133,362), não os externos.
//
// ADITIVO (2026-07): opcionalmente recebe `etnia` e `pose`.
//  • etnia — a intercantal varia por ancestralidade; aplica um ajuste conservador e
//    DOCUMENTADO ao refMm (default neutro onde não há base sólida). Sem etnia → idêntico.
//  • pose — medidas em mm assumem rosto fronto-paralelo. Fora disso há encurtamento por
//    perspectiva (erro relativo ≈ 1 − cosθ). Preenche `confiancaMm`/`avisoMm` SEM bloquear
//    (o bloqueio de 45° continua sendo do detector). Sem pose → confiança indefinida.

import type { Etnia, Landmarks, PoseEstimate, ScaleInfo, SexoBiologico } from "../../types";
import { INTERCANTAL_INTERNO } from "../../data/face-landmarks";
import { distPx } from "./vec";

/** Distância intercantal interna média por sexo (mm). Fonte: antropometria facial adulta. */
const REF_MM: Record<SexoBiologico, number> = {
  f: 31.3,
  m: 32.8,
  outro: 31.5,
};

/** Ajuste multiplicativo CONSERVADOR da intercantal por ancestralidade. Direção apoiada em
 *  antropometria (Farkas et al., variação internacional): populações do leste asiático e
 *  africana tendem a intercantal interna maior. Magnitudes propositalmente pequenas (≤3%) e
 *  neutras onde não há dado robusto — é um ajuste de 1ª ordem, não uma tabela definitiva. */
const ETNIA_FACTOR: Record<Etnia, number> = {
  caucasian: 1.0,
  east_asian: 1.03,
  african: 1.03,
  mena: 1.01,
  south_asian: 1.01,
  latino: 1.0, // miscigenado — sem base para ajuste direcional; mantém neutro
  nao_informado: 1.0,
};

/** Ângulo out-of-plane efetivo (graus) combinando yaw e pitch; roll não encurta medidas. */
function outOfPlaneDeg(pose: PoseEstimate): number {
  return Math.hypot(pose.yaw, pose.pitch);
}

export function computeScale(
  lms: Landmarks,
  imageWidth: number,
  imageHeight: number,
  sexo: SexoBiologico = "outro",
  etnia: Etnia = "nao_informado",
  pose?: PoseEstimate,
): ScaleInfo {
  const [a, b] = INTERCANTAL_INTERNO;
  const interCanthalPx = distPx(lms, a, b, imageWidth, imageHeight);
  const refMm = REF_MM[sexo] * (ETNIA_FACTOR[etnia] ?? 1.0);
  const mmPerPx = interCanthalPx > 0 ? refMm / interCanthalPx : 0;

  const out: ScaleInfo = {
    mmPerPx,
    interCanthalPx,
    refMm,
    refLabel: "distância intercantal interna",
  };

  if (pose) {
    const ang = outOfPlaneDeg(pose);
    // confiança = fração da medida preservada (cos do ângulo out-of-plane), limitada a [0,1]
    const confiancaMm = Math.max(0, Math.min(1, Math.cos((ang * Math.PI) / 180)));
    out.confiancaMm = confiancaMm;
    if (ang > 20) {
      out.avisoMm = `Pose ~${ang.toFixed(0)}° fora do plano — medidas em mm podem estar subestimadas em ~${((1 - confiancaMm) * 100).toFixed(0)}%. Refazer de frente para precisão.`;
    } else if (ang > 10) {
      out.avisoMm = `Leve rotação (~${ang.toFixed(0)}°) — medidas em mm com incerteza ~${((1 - confiancaMm) * 100).toFixed(0)}%.`;
    }
  }

  return out;
}

export function pxToMm(px: number, scale: ScaleInfo): number {
  return px * scale.mmPerPx;
}
