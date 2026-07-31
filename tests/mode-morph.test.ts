import { describe, it, expect } from "vitest";
import { morphEditsFromPlano } from "../src/engine/warp/mode-morph";
import type { CorrecaoMetrica } from "../src/engine/suggest/alignment";
import { LANDMARKS_MULHER } from "../src/data/landmarks-mulher";
import type { Landmarks } from "../src/types";

const W = 1000, H = 1333;
const lms: Landmarks = LANDMARKS_MULHER.map(([x, y]) => ({ x: x / 100, y: y / 100, z: 0 }));

function corr(over: Partial<CorrecaoMetrica>): CorrecaoMetrica {
  return {
    metrica: "narizLarguraRatio", regiao: "nasal-dorso", valorAtual: 1, alvo: 1,
    delta: 0, deltaRelativo: 0, zAntes: 0, dentroDaFaixa: true, direcao: "manter",
    ...over,
  };
}

describe("morphEditsFromPlano — plano vira prévia visível", () => {
  it("plano só com métricas dentro da faixa → nenhum edit", () => {
    const edits = morphEditsFromPlano([corr({}), corr({ metrica: "bocaLarguraRatio" })], lms, W, H);
    expect(edits).toHaveLength(0);
  });

  it("métrica fora da faixa (nariz largo, reduzir) → 2 edits nas asas, sinais opostos", () => {
    const edits = morphEditsFromPlano(
      [corr({ dentroDaFaixa: false, deltaRelativo: -0.08, direcao: "reduzir" })], lms, W, H);
    expect(edits).toHaveLength(2);
    expect(edits.every((e) => e.type === "push")).toBe(true);
    // reduzir largura → asas para DENTRO: lado direito (x<0.5) empurra +x, lado esquerdo −x
    const dir = edits.find((e) => (e.regiao ?? "").includes("dir"))!;
    const esq = edits.find((e) => (e.regiao ?? "").includes("esq"))!;
    expect(Math.sign(dir.dx!)).toBe(1);   // asa direita entra (para +x)
    expect(Math.sign(esq.dx!)).toBe(-1);  // asa esquerda entra (para −x)
  });

  it("magnitude do deslocamento cresce com |deltaRelativo| (Modo 2 desloca mais que Modo 1)", () => {
    const suave = morphEditsFromPlano(
      [corr({ dentroDaFaixa: false, deltaRelativo: -0.04, direcao: "reduzir" })], lms, W, H);
    const forte = morphEditsFromPlano(
      [corr({ dentroDaFaixa: false, deltaRelativo: -0.16, direcao: "reduzir" })], lms, W, H);
    const mag = (e: { dx?: number; dy?: number }) => Math.hypot(e.dx ?? 0, e.dy ?? 0);
    expect(mag(forte[0])).toBeGreaterThan(mag(suave[0]));
  });

  it("delta abaixo do piso não gera edit (evita ruído)", () => {
    const edits = morphEditsFromPlano(
      [corr({ dentroDaFaixa: false, deltaRelativo: 0.005, direcao: "aumentar" })], lms, W, H);
    expect(edits).toHaveLength(0);
  });

  it("mento para aumentar projeção → 1 push para baixo (alonga terço inferior frontal)", () => {
    const edits = morphEditsFromPlano(
      [corr({ metrica: "mentoProjRatio", regiao: "mento", dentroDaFaixa: false, deltaRelativo: 0.11, direcao: "aumentar" })],
      lms, W, H);
    expect(edits).toHaveLength(1);
    expect(edits[0].dy!).toBeGreaterThan(0); // +y = para baixo
    expect(Math.abs(edits[0].dx!)).toBeLessThan(1e-9);
  });

  it("mandibulaAfil: aumentar (alargar) empurra ângulos para FORA; reduzir (afilar) para DENTRO", () => {
    // right jaw angle sits at x<0.5 (foto não espelhada): "para fora" = dx<0, "para dentro" = dx>0
    const alargar = morphEditsFromPlano(
      [corr({ metrica: "mandibulaAfil", regiao: "mandibula", dentroDaFaixa: false, deltaRelativo: 0.1, direcao: "aumentar" })],
      lms, W, H);
    const dirA = alargar.find((e) => (e.regiao ?? "").includes("dir"))!;
    const esqA = alargar.find((e) => (e.regiao ?? "").includes("esq"))!;
    expect(Math.sign(dirA.dx!)).toBe(-1); // direito para fora = −x
    expect(Math.sign(esqA.dx!)).toBe(1);  // esquerdo para fora = +x

    const afilar = morphEditsFromPlano(
      [corr({ metrica: "mandibulaAfil", regiao: "mandibula", dentroDaFaixa: false, deltaRelativo: -0.1, direcao: "reduzir" })],
      lms, W, H);
    const dirR = afilar.find((e) => (e.regiao ?? "").includes("dir"))!;
    const esqR = afilar.find((e) => (e.regiao ?? "").includes("esq"))!;
    expect(Math.sign(dirR.dx!)).toBe(1);  // direito para dentro = +x
    expect(Math.sign(esqR.dx!)).toBe(-1); // esquerdo para dentro = −x
  });

  it("ids e group são consistentes e normalizados [0..1]", () => {
    const edits = morphEditsFromPlano(
      [corr({ metrica: "bocaLarguraRatio", regiao: "labios", dentroDaFaixa: false, deltaRelativo: 0.06, direcao: "aumentar" })],
      lms, W, H, "pv");
    for (const e of edits) {
      expect(e.group).toBe("pv");
      expect(e.cx).toBeGreaterThanOrEqual(0); expect(e.cx).toBeLessThanOrEqual(1);
      expect(e.cy).toBeGreaterThanOrEqual(0); expect(e.cy).toBeLessThanOrEqual(1);
    }
  });
});
