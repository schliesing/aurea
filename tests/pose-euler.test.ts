// Trava a convenção de Euler de estimatePose. A facialTransformationMatrix do MediaPipe é
// COLUMN-MAJOR; alimentamos matrizes de rotação puras conhecidas (yaw/pitch/roll) empacotadas
// dessa forma e conferimos que os ângulos saem com o valor e o SINAL certos. Verificado
// numericamente (Rz·Ry·Rx) antes de escrever este teste.

import { describe, it, expect } from "vitest";
import { estimatePose } from "../src/engine/mediapipe/pose";
import type { Landmarks } from "../src/types";

// Empacota uma rotação 3x3 (dada por linhas) em array 4x4 COLUMN-MAJOR (16 números).
function colMajor(rows: number[][]): number[] {
  const M = [
    [rows[0][0], rows[0][1], rows[0][2], 0],
    [rows[1][0], rows[1][1], rows[1][2], 0],
    [rows[2][0], rows[2][1], rows[2][2], 0],
    [0, 0, 0, 1],
  ];
  const out: number[] = [];
  for (let col = 0; col < 4; col++) for (let row = 0; row < 4; row++) out.push(M[row][col]);
  return out;
}
const d = (deg: number) => (deg * Math.PI) / 180;
const Ry = (t: number) => [[Math.cos(t), 0, Math.sin(t)], [0, 1, 0], [-Math.sin(t), 0, Math.cos(t)]];
const Rx = (t: number) => [[1, 0, 0], [0, Math.cos(t), -Math.sin(t)], [0, Math.sin(t), Math.cos(t)]];
const Rz = (t: number) => [[Math.cos(t), -Math.sin(t), 0], [Math.sin(t), Math.cos(t), 0], [0, 0, 1]];
function mul(A: number[][], B: number[][]) {
  return A.map((r, i) => B[0].map((_, j) => r.reduce((s, _v, k) => s + A[i][k] * B[k][j], 0)));
}
const lms: Landmarks = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));

describe("estimatePose — convenção de Euler (column-major)", () => {
  it("yaw puro de 30° recupera yaw≈30, pitch/roll≈0", () => {
    const p = estimatePose(lms, colMajor(Ry(d(30))));
    expect(p.yaw).toBeCloseTo(30, 1);
    expect(p.pitch).toBeCloseTo(0, 1);
    expect(p.roll).toBeCloseTo(0, 1);
  });
  it("pitch puro de 20° recupera pitch≈20", () => {
    const p = estimatePose(lms, colMajor(Rx(d(20))));
    expect(p.pitch).toBeCloseTo(20, 1);
    expect(Math.abs(p.yaw)).toBeLessThan(0.5);
  });
  it("roll puro de 15° recupera roll≈15", () => {
    const p = estimatePose(lms, colMajor(Rz(d(15))));
    expect(p.roll).toBeCloseTo(15, 1);
  });
  it("combinado Rz·Ry·Rx recupera os três ângulos", () => {
    const R = mul(mul(Rz(d(15)), Ry(d(30))), Rx(d(20)));
    const p = estimatePose(lms, R.flat().length === 9 ? colMajor(R) : colMajor(R));
    expect(p.yaw).toBeCloseTo(30, 0);
    expect(p.pitch).toBeCloseTo(20, 0);
    expect(p.roll).toBeCloseTo(15, 0);
  });
  it("sinal do yaw: +30 e -30 têm sinais opostos", () => {
    const pos = estimatePose(lms, colMajor(Ry(d(30))));
    const neg = estimatePose(lms, colMajor(Ry(d(-30))));
    expect(Math.sign(pos.yaw)).toBe(-Math.sign(neg.yaw));
    expect(pos.yaw).toBeCloseTo(-neg.yaw, 1);
  });
  it("gate: yaw 50° marca confiavel=false; frontal marca true", () => {
    expect(estimatePose(lms, colMajor(Ry(d(50)))).confiavel).toBe(false);
    expect(estimatePose(lms, colMajor(Ry(d(5)))).confiavel).toBe(true);
  });
  it("matriz zerada cai no fallback por landmarks (não quebra)", () => {
    const p = estimatePose(lms, new Array(16).fill(0));
    expect(Number.isFinite(p.yaw)).toBe(true);
  });
});
