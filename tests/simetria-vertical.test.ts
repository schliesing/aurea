// Testes da correção de simetria VERTICAL (canting). Antes desta correção, a simetria só
// media o resíduo HORIZONTAL (perpendicular ao eixo médio) — um par com um lado mais ALTO
// que o outro (canting) pontuava 0%. Estes testes fixam esse comportamento e garantem que o
// caminho horizontal antigo NÃO mudou (compatibilidade).

import { describe, it, expect } from "vitest";
import { computeSimetria } from "../src/engine/geometry/simetria";
import type { Landmarks, ScaleInfo } from "../src/types";

// Constrói um conjunto de 478 landmarks sintético e simétrico o suficiente para o eixo médio
// sair vertical, e permite deslocar pares específicos para injetar assimetria controlada.
function makeFace(): Landmarks {
  const lms: Landmarks = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  const set = (i: number, x: number, y: number) => (lms[i] = { x, y, z: 0 });
  // linha média (x=0.5), de cima para baixo
  set(9, 0.5, 0.30);   // glabela
  set(168, 0.5, 0.40); // nasion
  set(1, 0.5, 0.52);   // pronasale
  set(2, 0.5, 0.55);   // subnasale
  set(0, 0.5, 0.60);   // labio sup centro
  set(17, 0.5, 0.66);  // labio inf centro
  set(199, 0.5, 0.72); // pogonio
  set(152, 0.5, 0.76); // menton
  // bordas faciais (largura)
  set(234, 0.28, 0.47); // face dir
  set(454, 0.72, 0.47); // face esq
  // pares bilaterais, perfeitamente simétricos em X e mesma altura em Y
  const pairs: Array<[number, number, number, number]> = [
    [33, 263, 0.36, 0.43],  // cantos externos olhos
    [133, 362, 0.45, 0.43], // cantos internos olhos
    [129, 358, 0.46, 0.51], // asas nariz
    [61, 291, 0.43, 0.60],  // comissuras
    [116, 345, 0.33, 0.50], // zigomáticos
    [105, 334, 0.42, 0.36], // sobrancelhas
  ];
  for (const [ri, li, dx, y] of pairs) {
    set(ri, 0.5 - (dx - 0.5) * -1 - (0.5 - dx) * 0, y); // right side at x<0.5
    set(ri, dx, y);
    set(li, 1 - dx, y);
  }
  return lms;
}

const scale: ScaleInfo = { mmPerPx: 0.3, interCanthalPx: 100, refMm: 31.5, refLabel: "intercantal interna" };
const W = 1000, H = 1000;

describe("simetria — componente vertical (canting)", () => {
  it("rosto simétrico: horizontal, canting e combinado ~0", () => {
    const s = computeSimetria(makeFace(), W, H, scale);
    expect(s.globalPct).toBeLessThan(1);
    expect(s.cantingPct ?? 99).toBeLessThan(1);
    expect(s.combinedPct ?? 99).toBeLessThan(1);
    expect(s.status).toBe("ideal");
    expect(s.statusCombinado).toBe("ideal");
    expect(s.notaCombinada).toBeUndefined();
  });

  it("um olho 8% mais alto: horizontal continua ~0 MAS canting/combinado disparam", () => {
    const lms = makeFace();
    // sobe o canto externo do olho direito (33) em 8% da altura, mantendo o mesmo x
    lms[33] = { x: lms[33].x, y: lms[33].y - 0.08, z: 0 };
    lms[133] = { x: lms[133].x, y: lms[133].y - 0.08, z: 0 };
    const s = computeSimetria(lms, W, H, scale);
    // o resíduo horizontal NÃO enxerga esse tipo de assimetria (ponto cego histórico)
    expect(s.globalPct).toBeLessThan(1.5);
    // o novo componente vertical SIM
    expect(s.cantingPct ?? 0).toBeGreaterThan(3);
    expect(s.combinedPct ?? 0).toBeGreaterThan(3);
    // e o status combinado sobe (não fica "ideal" como o status horizontal)
    expect(s.statusCombinado === "atencao" || s.statusCombinado === "fora").toBe(true);
    // `nota` (campo antigo) NAO muda de comportamento: segue derivada do status horizontal
    expect(/VERTICAL/i.test(s.nota)).toBe(false);
    // o aviso de canting vai no campo NOVO notaCombinada
    expect(/VERTICAL|mais alto/i.test(s.notaCombinada ?? "")).toBe(true);
  });

  it("compatibilidade: assimetria horizontal pura ainda pontua no campo antigo", () => {
    const lms = makeFace();
    // afasta o olho direito (33) horizontalmente do eixo em 6% da largura
    lms[33] = { x: lms[33].x - 0.06, y: lms[33].y, z: 0 };
    const s = computeSimetria(lms, W, H, scale);
    expect(s.globalPct).toBeGreaterThan(1); // campo antigo reage, como antes
    expect(Number.isFinite(s.combinedPct ?? NaN)).toBe(true);
  });

  it("campos antigos seguem presentes e finitos (nenhum consumidor quebra)", () => {
    const s = computeSimetria(makeFace(), W, H, scale);
    expect(Number.isFinite(s.globalPct)).toBe(true);
    expect(Number.isFinite(s.desvioMentoMm)).toBe(true);
    expect(Array.isArray(s.pares) && s.pares.length > 0).toBe(true);
    expect(typeof s.nota).toBe("string");
  });
});
