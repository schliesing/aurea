import type { PoseEstimate, ViewKind } from "../types";

export type CaptureQualityLevel = "boa" | "atencao" | "bloqueada";

export interface CaptureQualityInput {
  kind: ViewKind;
  width?: number;
  height?: number;
  faceDetected: boolean;
  pose?: PoseEstimate;
}

export interface CaptureQuality {
  level: CaptureQualityLevel;
  label: string;
  issues: string[];
  canAnalyze: boolean;
}

/** Avaliação conservadora da captura antes da análise. Não estima iluminação/foco sem pixels;
 *  limita-se a sinais verificáveis: resolução, detecção e pose. */
export function assessCaptureQuality(input: CaptureQualityInput): CaptureQuality {
  const issues: string[] = [];
  const width = input.width ?? 0;
  const height = input.height ?? 0;
  const shortestSide = Math.min(width, height);

  if (shortestSide > 0 && shortestSide < 480) {
    issues.push("Resolução insuficiente: use pelo menos 480 px no menor lado.");
  } else if (shortestSide > 0 && shortestSide < 720) {
    issues.push("Resolução limitada: prefira 720 px ou mais no menor lado.");
  }

  if (input.kind === "frontal") {
    if (!input.faceDetected) issues.push("Rosto frontal não detectado.");
    if (input.pose && !input.pose.confiavel) {
      issues.push(input.pose.aviso ?? "Rotação excessiva: refaça a foto de frente.");
    } else if (input.pose?.aviso) {
      issues.push(input.pose.aviso);
    }
  }

  const blocked =
    (shortestSide > 0 && shortestSide < 480) ||
    (input.kind === "frontal" && (!input.faceDetected || input.pose?.confiavel === false));
  if (blocked) {
    return { level: "bloqueada", label: "Refazer captura", issues, canAnalyze: false };
  }
  if (issues.length > 0) {
    return { level: "atencao", label: "Aceita com atenção", issues, canAnalyze: true };
  }
  return { level: "boa", label: "Captura adequada", issues, canAnalyze: true };
}
