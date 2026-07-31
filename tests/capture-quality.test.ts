import { describe, expect, it } from "vitest";
import { assessCaptureQuality } from "../src/lib/capture-quality";

describe("qualidade de captura", () => {
  it("libera frontal detectada, reta e com boa resolução", () => {
    const q = assessCaptureQuality({
      kind: "frontal",
      width: 1200,
      height: 1600,
      faceDetected: true,
      pose: { yaw: 2, pitch: 1, roll: 0, confiavel: true },
    });
    expect(q).toMatchObject({ level: "boa", canAnalyze: true });
  });

  it("bloqueia frontal sem rosto", () => {
    const q = assessCaptureQuality({ kind: "frontal", width: 1200, height: 1600, faceDetected: false });
    expect(q).toMatchObject({ level: "bloqueada", canAnalyze: false });
  });

  it("bloqueia pose frontal não confiável", () => {
    const q = assessCaptureQuality({
      kind: "frontal",
      width: 1200,
      height: 1600,
      faceDetected: true,
      pose: { yaw: 50, pitch: 0, roll: 0, confiavel: false, aviso: "rotação" },
    });
    expect(q).toMatchObject({ level: "bloqueada", canAnalyze: false });
  });

  it("aceita perfil sem detecção frontal porque segue por pontos", () => {
    const q = assessCaptureQuality({
      kind: "perfil-direito",
      width: 1200,
      height: 1600,
      faceDetected: false,
    });
    expect(q).toMatchObject({ level: "boa", canAnalyze: true });
  });

  it("bloqueia qualquer imagem abaixo de 480 px no menor lado", () => {
    const q = assessCaptureQuality({
      kind: "perfil-direito",
      width: 320,
      height: 640,
      faceDetected: false,
    });
    expect(q).toMatchObject({ level: "bloqueada", canAnalyze: false });
  });
});
