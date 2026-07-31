// Testa a métrica de cobertura da profundidade e a fusão opt-in do z externo (insightface).
// Puro/determinístico — não depende do serviço FastAPI: a fusão recebe pontos 3D externos
// como argumento, então o teste injeta pontos sintéticos.

import { describe, it, expect } from "vitest";
import {
  depthCoverageAt,
  depthCoverageMean,
  depthCoverageGrid,
  fuseExternalZ,
} from "../src/engine/warp/depth-quality";
import type { Landmarks } from "../src/types";

function fewLandmarks(): Landmarks {
  // três landmarks agrupados no centro; bordas ficam descobertas
  const lms: Landmarks = [
    { x: 0.5, y: 0.5, z: 0.1 },
    { x: 0.52, y: 0.5, z: 0.1 },
    { x: 0.5, y: 0.52, z: 0.1 },
  ];
  return lms;
}

describe("qualidade da profundidade — cobertura", () => {
  it("cobertura alta em cima de um landmark, baixa numa borda distante", () => {
    const lms = fewLandmarks();
    const perto = depthCoverageAt(lms, 0.5, 0.5);
    const longe = depthCoverageAt(lms, 0.05, 0.95);
    expect(perto).toBeGreaterThan(0.9);
    expect(longe).toBeLessThan(0.1);
    expect(perto).toBeGreaterThan(longe);
  });

  it("cobertura é 0..1 e finita em toda a grade", () => {
    const g = depthCoverageGrid(fewLandmarks(), 16);
    expect(g.length).toBe(17 * 17);
    for (const v of g) {
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it("média de cobertura reflete a densidade local de landmarks", () => {
    const lms = fewLandmarks();
    const centro = depthCoverageMean(lms, [[0.5, 0.5], [0.51, 0.51]]);
    const periferia = depthCoverageMean(lms, [[0.1, 0.1], [0.9, 0.9]]);
    expect(centro).toBeGreaterThan(periferia);
  });
});

describe("fusão opt-in do z externo (perfil / insightface)", () => {
  it("confExterna=0 → cópia idêntica (identidade) e NÃO muta a entrada", () => {
    const lms: Landmarks = [{ x: 0.4, y: 0.4, z: 0.2 }];
    const antes = JSON.stringify(lms);
    const out = fuseExternalZ(lms, [{ x: 0.4, y: 0.4, z: 0.9 }], 0);
    expect(out[0].z).toBeCloseTo(0.2, 6);
    expect(JSON.stringify(lms)).toBe(antes); // entrada intacta
    expect(out).not.toBe(lms); // cópia, não a mesma referência
  });

  it("confExterna=1 substitui o z pelo ponto externo próximo", () => {
    const lms: Landmarks = [{ x: 0.4, y: 0.4, z: 0.2 }];
    const out = fuseExternalZ(lms, [{ x: 0.41, y: 0.4, z: 0.9 }], 1);
    expect(out[0].z).toBeCloseTo(0.9, 6);
  });

  it("mistura proporcional (0.5) fica no meio", () => {
    const lms: Landmarks = [{ x: 0.4, y: 0.4, z: 0.2 }];
    const out = fuseExternalZ(lms, [{ x: 0.4, y: 0.4, z: 0.8 }], 0.5);
    expect(out[0].z).toBeCloseTo(0.5, 6);
  });

  it("ponto externo fora do raio não altera o z", () => {
    const lms: Landmarks = [{ x: 0.4, y: 0.4, z: 0.2 }];
    const out = fuseExternalZ(lms, [{ x: 0.9, y: 0.9, z: 0.9 }], 1, 0.06);
    expect(out[0].z).toBeCloseTo(0.2, 6);
  });
});
