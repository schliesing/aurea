import { describe, it, expect } from "vitest";
import { medidasHarmonicas } from "../src/engine/geometry/harmonic-measure";
import { LANDMARKS_MULHER } from "../src/data/landmarks-mulher";
import type { Landmarks } from "../src/types";

const IMG_W = 1000, IMG_H = 1333;

describe("medidasHarmonicas — extração das 7 métricas frontais", () => {
  const real: Landmarks = LANDMARKS_MULHER.map(([x, y]) => ({ x: x / 100, y: y / 100, z: 0 }));

  it("devolve as 7 métricas para a fixture real, todas finitas e positivas", () => {
    const m = medidasHarmonicas(real, IMG_W, IMG_H);
    const chaves = [
      "intercantalRatio", "olhoLarguraRatio", "narizLarguraRatio", "bocaLarguraRatio",
      "bocaAlturaRatio", "mentoProjRatio", "mandibulaAfil",
    ] as const;
    for (const k of chaves) {
      expect(m[k]).toBeDefined();
      expect(Number.isFinite(m[k]!)).toBe(true);
      expect(m[k]!).toBeGreaterThan(0);
    }
  });

  it("as razões estão em ordens de grandeza plausíveis", () => {
    const m = medidasHarmonicas(real, IMG_W, IMG_H);
    // regra dos cinco olhos: intercantal ~ 1 largura de olho (tolerância ampla)
    expect(m.intercantalRatio!).toBeGreaterThan(0.6);
    expect(m.intercantalRatio!).toBeLessThan(1.6);
    // boca costuma ser ~1.3–1.7x a base alar
    expect(m.bocaLarguraRatio!).toBeGreaterThan(1.0);
    expect(m.bocaLarguraRatio!).toBeLessThan(2.2);
    // afilamento mandibular < 1 (bigonial < bizigomático)
    expect(m.mandibulaAfil!).toBeGreaterThan(0.5);
    expect(m.mandibulaAfil!).toBeLessThan(1.1);
  });

  it("omite métricas quando o landmark essencial está degenerado (não inventa)", () => {
    // zera olhos → intercantalRatio/olhoLarguraRatio caem fora (olhoMedia 0)
    const degen: Landmarks = real.map((p) => ({ ...p }));
    for (const i of [33, 133, 362, 263]) degen[i] = { x: 0.5, y: 0.5, z: 0 };
    const m = medidasHarmonicas(degen, IMG_W, IMG_H);
    expect(m.intercantalRatio).toBeUndefined();
    expect(m.olhoLarguraRatio).toBeUndefined();
    // as demais (boca, mandíbula) continuam presentes
    expect(m.bocaLarguraRatio).toBeDefined();
  });
});
