import { describe, it, expect } from "vitest";
import { LANDMARKS_MULHER } from "../src/data/landmarks-mulher";
import type { Landmarks } from "../src/types";
import { computeMetrics } from "../src/engine/geometry/metrics";
import { computeScale } from "../src/engine/geometry/scale";
import { faixaFrontal } from "../src/data/ethnicity-norms";

// A fixture vem em % (0–100) numa foto 1000x1333. Converte p/ Landmarks normalizados.
const IMG_W = 1000;
const IMG_H = 1333;
const lms: Landmarks = LANDMARKS_MULHER.map(([xPct, yPct]) => ({
  x: xPct / 100,
  y: yPct / 100,
  z: 0,
}));

describe("fixture real de 478 landmarks", () => {
  it("tem 478 pontos", () => {
    expect(lms).toHaveLength(478);
  });
});

describe("computeScale", () => {
  it("produz mm/px positivo e finito a partir da intercantal interna", () => {
    const s = computeScale(lms, IMG_W, IMG_H, "f");
    expect(s.mmPerPx).toBeGreaterThan(0);
    expect(Number.isFinite(s.mmPerPx)).toBe(true);
    expect(s.interCanthalPx).toBeGreaterThan(0);
    expect(s.refMm).toBeCloseTo(31.3, 1);
  });

  it("calibra a face para uma largura plausível (intercantal ~25–45mm)", () => {
    const s = computeScale(lms, IMG_W, IMG_H, "f");
    const interCanthalMm = s.interCanthalPx * s.mmPerPx;
    expect(interCanthalMm).toBeCloseTo(31.3, 1);
  });
});

describe("computeMetrics", () => {
  const m = computeMetrics(lms, IMG_W, IMG_H, "f");

  it("terços: razões finitas e em faixa plausível", () => {
    expect(Number.isFinite(m.tercos.ratio1)).toBe(true);
    expect(Number.isFinite(m.tercos.ratio2)).toBe(true);
    // ratio1 (sup/médio) pode ser baixo: o tricótion é o topo da malha, não a linha
    // do cabelo, subestimando o terço superior (ver nota de limitação).
    expect(m.tercos.ratio1).toBeGreaterThan(0.35);
    expect(m.tercos.ratio1).toBeLessThan(2);
    expect(m.tercos.ratio2).toBeGreaterThan(0.5);
    expect(m.tercos.ratio2).toBeLessThan(2);
  });

  it("terços: emite ressalva do tricótion quando o terço superior é subestimado", () => {
    if (m.tercos.ratio1 < 0.7) {
      expect(m.tercos.nota).toMatch(/tricótion/i);
    }
  });

  it("quintos: 5 larguras positivas e ratioFifth plausível", () => {
    expect(m.quintos.largurasPx.every((w) => w > 0)).toBe(true);
    expect(Number.isFinite(m.quintos.ratioFifth)).toBe(true);
    expect(m.quintos.ratioFifth).toBeGreaterThan(0.6);
    expect(m.quintos.ratioFifth).toBeLessThan(1.6);
    expect(Number.isFinite(m.quintos.ratioAlar)).toBe(true);
  });

  it("não gera NaN em nenhuma métrica-chave", () => {
    const vals = [m.tercos.ratio1, m.tercos.ratio2, m.quintos.ratioFifth, m.quintos.ratioAlar, m.scale.mmPerPx];
    expect(vals.some((v) => Number.isNaN(v))).toBe(false);
  });

  it("simetria: face real é razoavelmente simétrica (assimetria média < 8%)", () => {
    expect(Number.isFinite(m.simetria.globalPct)).toBe(true);
    expect(m.simetria.globalPct).toBeGreaterThanOrEqual(0);
    expect(m.simetria.globalPct).toBeLessThan(8);
    expect(Number.isFinite(m.simetria.desvioMentoMm)).toBe(true);
    expect(m.simetria.pares).toHaveLength(7);
  });

  it("quintos carrega a procedência da faixa (varia por sexo/etnia)", () => {
    expect(m.quintos.fonte?.autor).toMatch(/Farkas/);
  });
});

describe("faixas frontais por sexo×etnia (quintos)", () => {
  it("base alar tem faixa MAIS LARGA p/ african/east_asian (não rotula variação normal)", () => {
    const neutro = faixaFrontal("alar", "f", "nao_informado");
    expect(faixaFrontal("alar", "f", "african").idealMax).toBeGreaterThan(neutro.idealMax);
    expect(faixaFrontal("alar", "f", "east_asian").idealMax).toBeGreaterThan(neutro.idealMax);
  });

  it("homem tem faixa de largura facial levemente maior que mulher", () => {
    expect(faixaFrontal("fifths", "m", "nao_informado").idealMax).toBeGreaterThan(
      faixaFrontal("fifths", "f", "nao_informado").idealMax,
    );
  });

  it("uma base alar larga (1.3) é 'fora' no neutro mas tolerada p/ african", () => {
    expect(1.3 <= faixaFrontal("alar", "f", "nao_informado").atencaoMax).toBe(false);
    expect(1.3 <= faixaFrontal("alar", "f", "african").atencaoMax).toBe(true);
  });

  it("etnia sem dado específico carrega ressalva honesta", () => {
    expect(faixaFrontal("fifths", "f", "nao_informado").fonte.nota).toMatch(/sem dado populacional/);
  });
});
