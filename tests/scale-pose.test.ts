// Testa a confiança das medidas em mm em função da pose (aditivo, sem bloquear) e o ajuste
// da referência intercantal por etnia. Sem pose → comportamento idêntico ao anterior.

import { describe, it, expect } from "vitest";
import { computeScale } from "../src/engine/geometry/scale";
import type { Landmarks, PoseEstimate } from "../src/types";

// landmarks mínimos: só a intercantal interna (133,362) importa para a escala
function lmsWithIntercanthal(px: number): Landmarks {
  const lms: Landmarks = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  // largura de imagem 1000 → separa 133 e 362 por `px` pixels, centrados
  lms[133] = { x: 0.5 - px / 2000, y: 0.45, z: 0 };
  lms[362] = { x: 0.5 + px / 2000, y: 0.45, z: 0 };
  return lms;
}
const W = 1000, H = 1000;
const pose = (yaw: number, pitch = 0): PoseEstimate => ({ yaw, pitch, roll: 0, confiavel: true });

describe("escala — confiança em mm por pose", () => {
  it("sem pose: comportamento idêntico (sem campos de confiança)", () => {
    const s = computeScale(lmsWithIntercanthal(100), W, H, "outro");
    expect(s.confiancaMm).toBeUndefined();
    expect(s.avisoMm).toBeUndefined();
    expect(s.mmPerPx).toBeGreaterThan(0);
  });

  it("pose frontal: confiança ~1 e sem aviso", () => {
    const s = computeScale(lmsWithIntercanthal(100), W, H, "outro", "nao_informado", pose(2, 1));
    expect(s.confiancaMm ?? 0).toBeGreaterThan(0.99);
    expect(s.avisoMm).toBeUndefined();
  });

  it("yaw 30°: confiança cai (~cos30=0.87) e emite aviso", () => {
    const s = computeScale(lmsWithIntercanthal(100), W, H, "outro", "nao_informado", pose(30));
    expect(s.confiancaMm ?? 1).toBeLessThan(0.9);
    expect(s.confiancaMm ?? 1).toBeGreaterThan(0.8);
    expect(typeof s.avisoMm).toBe("string");
    expect(/mm/.test(s.avisoMm ?? "")).toBe(true);
  });

  it("leve rotação 12°: aviso brando, confiança ainda alta", () => {
    const s = computeScale(lmsWithIntercanthal(100), W, H, "outro", "nao_informado", pose(12));
    expect(s.confiancaMm ?? 0).toBeGreaterThan(0.95);
    expect(typeof s.avisoMm).toBe("string");
  });

  it("etnia ajusta a referência mm de forma conservadora (≤3%)", () => {
    const base = computeScale(lmsWithIntercanthal(100), W, H, "f", "caucasian");
    const ea = computeScale(lmsWithIntercanthal(100), W, H, "f", "east_asian");
    expect(ea.refMm).toBeGreaterThan(base.refMm);
    expect(ea.refMm / base.refMm).toBeLessThanOrEqual(1.03 + 1e-9);
  });
});
