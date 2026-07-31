import { describe, it, expect } from "vitest";
import { classifyFaceShape, type FaceShape } from "../src/engine/geometry/face-shape";
import { LANDMARKS_MULHER } from "../src/data/landmarks-mulher";
import type { Landmarks } from "../src/types";

const IMG_W = 1000, IMG_H = 1333;

// Fixtures de contorno derivadas de geometrias canônicas (as mesmas calibradas no estudo).
// Só os índices de contorno importam ao classificador; o resto do vetor de 478 fica em (0,0,0).
type Pt = [number, number];
const FIX: Record<FaceShape, Record<number, Pt>> = {
  oval: {10:[50.00,10.00],116:[15.00,42.37],152:[50.00,87.08],172:[22.00,71.66],234:[18.50,26.96],345:[85.00,42.37],397:[78.00,71.66],454:[81.50,26.96]},
  redondo: {10:[50.00,10.00],116:[6.00,38.24],152:[50.00,77.24],172:[12.00,65.14],234:[9.00,24.79],345:[94.00,38.24],397:[88.00,65.14],454:[91.00,24.79]},
  quadrado: {10:[50.00,10.00],116:[7.50,40.31],152:[50.00,82.16],172:[9.50,72.78],234:[9.50,25.88],345:[92.50,40.31],397:[90.50,72.78],454:[90.50,25.88]},
  triangular: {10:[50.00,10.00],116:[13.50,41.00],152:[50.00,83.80],172:[24.50,69.04],234:[10.50,26.24],345:[86.50,41.00],397:[75.50,69.04],454:[89.50,26.24]},
  oblongo: {10:[50.00,10.00],116:[20.00,49.26],152:[50.00,103.48],172:[24.00,86.65],234:[22.50,30.57],345:[80.00,49.26],397:[76.00,86.65],454:[77.50,30.57]},
};

function build(pts: Record<number, Pt>): Landmarks {
  const lms: Landmarks = Array.from({ length: 478 }, () => ({ x: 0, y: 0, z: 0 }));
  for (const [i, [xp, yp]] of Object.entries(pts)) {
    lms[Number(i)] = { x: xp / 100, y: yp / 100, z: 0 };
  }
  return lms;
}

describe("classifyFaceShape — cada arquétipo é reconhecido", () => {
  for (const shape of Object.keys(FIX) as FaceShape[]) {
    it(`reconhece formato ${shape}`, () => {
      const res = classifyFaceShape(build(FIX[shape]), IMG_W, IMG_H);
      expect(res.dominante).toBe(shape);
    });
  }
});

describe("classifyFaceShape — propriedades da saída", () => {
  it("escores somam ~1 e são todos finitos (softmax de pertencimento)", () => {
    const res = classifyFaceShape(build(FIX.oval), IMG_W, IMG_H);
    const soma = Object.values(res.scores).reduce((a, b) => a + b, 0);
    expect(soma).toBeCloseTo(1, 6);
    expect(Object.values(res.scores).every((s) => Number.isFinite(s) && s >= 0)).toBe(true);
  });

  it("pureza é a folga entre 1º e 2º e fica em [0,1]", () => {
    const res = classifyFaceShape(build(FIX.quadrado), IMG_W, IMG_H);
    expect(res.pureza).toBeGreaterThanOrEqual(0);
    expect(res.pureza).toBeLessThanOrEqual(1);
    // quadrado é bem separável → pureza não-trivial
    expect(res.pureza).toBeGreaterThan(0.1);
  });

  it("expõe as razões antropométricas medidas (transparência do laudo)", () => {
    const res = classifyFaceShape(build(FIX.triangular), IMG_W, IMG_H);
    // triangular (coração): têmpora larga vs mandíbula estreita → templeJawRatio alto
    expect(res.razoes.templeJawRatio).toBeGreaterThan(1.2);
    expect(Number.isFinite(res.razoes.anguloGonial)).toBe(true);
  });

  it("classifica a fixture REAL sem erro e com formato plausível", () => {
    const real: Landmarks = LANDMARKS_MULHER.map(([x, y]) => ({ x: x / 100, y: y / 100, z: 0 }));
    const res = classifyFaceShape(real, IMG_W, IMG_H);
    expect(Object.keys(FIX)).toContain(res.dominante);
    const soma = Object.values(res.scores).reduce((a, b) => a + b, 0);
    expect(soma).toBeCloseTo(1, 6);
  });
});
