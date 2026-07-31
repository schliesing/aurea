import { describe, it, expect } from "vitest";
import {
  buildAdjacency, geodesicDistances, meshFalloff, propagateDragOverMesh,
} from "../src/engine/warp/mesh-propagate";
import { LANDMARKS_MULHER } from "../src/data/landmarks-mulher";
import type { Landmarks } from "../src/types";

const lms: Landmarks = LANDMARKS_MULHER.map(([x, y]) => ({ x: x / 100, y: y / 100, z: 0 }));

describe("mesh-propagate — arraste propaga pela malha", () => {
  it("meshFalloff: 1 na origem, 0 no raio, monotônico", () => {
    expect(meshFalloff(0, 0.2)).toBeCloseTo(1, 6);
    expect(meshFalloff(0.2, 0.2)).toBeCloseTo(0, 6);
    expect(meshFalloff(0.1, 0.2)).toBeGreaterThan(0);
    expect(meshFalloff(0.05, 0.2)).toBeGreaterThan(meshFalloff(0.15, 0.2));
    expect(meshFalloff(Infinity, 0.2)).toBe(0);
  });

  it("adjacência é simétrica e cobre a origem", () => {
    const adj = buildAdjacency(lms);
    expect(adj.size).toBeGreaterThan(400); // maioria dos 478 landmarks tem vizinhos
    // simetria: se 152 conecta a X, X conecta a 152
    const viz = adj.get(152) ?? [];
    expect(viz.length).toBeGreaterThan(0);
    for (const [v] of viz) {
      expect((adj.get(v) ?? []).some(([w]) => w === 152)).toBe(true);
    }
  });

  it("distância geodésica: origem=0, vizinhos>0, cresce com afastamento", () => {
    const adj = buildAdjacency(lms);
    const d = geodesicDistances(152, adj); // mento
    expect(d.get(152)).toBe(0);
    const vizinho = (adj.get(152) ?? [])[0][0];
    expect(d.get(vizinho)!).toBeGreaterThan(0);
    // um ponto claramente distante (testa, 10) está mais longe que um vizinho imediato
    expect(d.get(10)!).toBeGreaterThan(d.get(vizinho)!);
  });

  it("propagação: a âncora move o máximo; um vizinho move MENOS; ponto distante ~não move", () => {
    const adj = buildAdjacency(lms);
    const raio = 0.15;
    const out = propagateDragOverMesh(lms, [{ index: 152, dx: 0, dy: 0.03, raio }], adj);
    const dyAncora = out[152].y - lms[152].y;
    const vizinho = (adj.get(152) ?? [])[0][0];
    const dyViz = out[vizinho].y - lms[vizinho].y;
    const dyTesta = out[10].y - lms[10].y; // longe do mento
    expect(dyAncora).toBeCloseTo(0.03, 6);          // âncora recebe o vetor cheio
    expect(dyViz).toBeGreaterThan(0);                // vizinho acompanha
    expect(dyViz).toBeLessThan(dyAncora);            // mas menos que a âncora
    expect(Math.abs(dyTesta)).toBeLessThan(1e-9);    // fora do raio: não move
  });

  it("não muta a entrada (pureza)", () => {
    const snap = JSON.stringify(lms);
    propagateDragOverMesh(lms, [{ index: 152, dx: 0.01, dy: 0.01, raio: 0.1 }]);
    expect(JSON.stringify(lms)).toBe(snap);
  });

  it("sem âncoras → landmarks inalterados (mesma referência)", () => {
    expect(propagateDragOverMesh(lms, [])).toBe(lms);
  });
});
