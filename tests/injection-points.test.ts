import { describe, it, expect } from "vitest";
import type { Landmarks } from "../src/types";
import type { RegiaoId } from "../src/data/landmarks-regioes";
import { LANDMARKS_MULHER } from "../src/data/landmarks-mulher";
import { regionCentroids, limitAt } from "../src/engine/warp/clamps";
import {
  resolveAnchor,
  INJECTION_POINT_SETS,
  INJECTION_SET_BY_ID,
  pointSetsForProcedure,
} from "../src/data/injection-points";

const lms: Landmarks = LANDMARKS_MULHER.map(([x, y]) => ({ x: x / 100, y: y / 100, z: 0 }));
// mesma escala usada no app real: intercantal interna (133↔362) ≈ 31,5mm
const IMG_W = 1000;
const IMG_H = 1333;
const dist = (a: number, b: number) =>
  Math.hypot((lms[a].x - lms[b].x) * IMG_W, (lms[a].y - lms[b].y) * IMG_H);
const MM_PER_PX = 31.5 / dist(133, 362);

describe("resolveAnchor — landmark", () => {
  it("devolve a posição exata do landmark, sem transformação", () => {
    const r = resolveAnchor({ kind: "landmark", landmarkIndex: 205 }, lms, MM_PER_PX, IMG_W, IMG_H);
    expect(r).toEqual({ x0: lms[205].x, y0: lms[205].y });
  });

  it("landmark inexistente (fora do array) devolve null", () => {
    const r = resolveAnchor({ kind: "landmark", landmarkIndex: 99999 }, lms, MM_PER_PX, IMG_W, IMG_H);
    expect(r).toBeNull();
  });
});

describe("resolveAnchor — offset (mm → normalizado)", () => {
  it("dxMm positivo desloca pra direita na imagem (x aumenta)", () => {
    const base = 168; // NASION, na linha média
    const r = resolveAnchor({ kind: "offset", baseIndex: base, dxMm: 10 }, lms, MM_PER_PX, IMG_W, IMG_H)!;
    expect(r.x0).toBeGreaterThan(lms[base].x);
    expect(r.y0).toBeCloseTo(lms[base].y, 6); // só dx, y não muda
  });

  it("dyMm positivo desloca pra baixo na imagem (y aumenta)", () => {
    const base = 168;
    const r = resolveAnchor({ kind: "offset", baseIndex: base, dyMm: 5 }, lms, MM_PER_PX, IMG_W, IMG_H)!;
    expect(r.y0).toBeGreaterThan(lms[base].y);
    expect(r.x0).toBeCloseTo(lms[base].x, 6);
  });

  it("offset de 0mm coincide com o landmark base", () => {
    const r = resolveAnchor({ kind: "offset", baseIndex: 168 }, lms, MM_PER_PX, IMG_W, IMG_H)!;
    expect(r.x0).toBeCloseTo(lms[168].x, 6);
    expect(r.y0).toBeCloseTo(lms[168].y, 6);
  });

  it("distância real resultante (em mm) bate com o valor pedido", () => {
    const base = 9; // GLABELA
    const alvoMm = 15;
    const r = resolveAnchor({ kind: "offset", baseIndex: base, dxMm: alvoMm }, lms, MM_PER_PX, IMG_W, IMG_H)!;
    const distReal = Math.hypot((r.x0 - lms[base].x) * IMG_W, (r.y0 - lms[base].y) * IMG_H) * MM_PER_PX;
    expect(distReal).toBeCloseTo(alvoMm, 1);
  });

  it("mmPerPx inválido (0/negativo) devolve null em vez de dividir por zero", () => {
    expect(resolveAnchor({ kind: "offset", baseIndex: 168, dxMm: 5 }, lms, 0, IMG_W, IMG_H)).toBeNull();
  });
});

describe("catálogo de pontos por procedimento", () => {
  it("cada InjectionPoint tem id único dentro do conjunto", () => {
    for (const set of INJECTION_POINT_SETS) {
      const ids = set.points.map((p) => p.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("todo landmarkIndex referenciado existe na fixture (0..477)", () => {
    for (const set of INJECTION_POINT_SETS) {
      for (const p of set.points) {
        if (p.anchor.kind === "landmark") {
          expect(p.anchor.landmarkIndex).toBeGreaterThanOrEqual(0);
          expect(p.anchor.landmarkIndex).toBeLessThan(lms.length);
        } else {
          expect(p.anchor.baseIndex).toBeGreaterThanOrEqual(0);
          expect(p.anchor.baseIndex).toBeLessThan(lms.length);
        }
      }
    }
  });

  it("pointSetsForProcedure encontra os conjuntos de um procedimento", () => {
    expect(pointSetsForProcedure("ah-jaw")).toHaveLength(1);
    expect(pointSetsForProcedure("procedimento-inexistente")).toHaveLength(0);
  });

  it("INJECTION_SET_BY_ID indexa pelo id do conjunto (não do procedimento)", () => {
    expect(INJECTION_SET_BY_ID["ah-jaw"]?.procedureId).toBe("ah-jaw");
  });

  it("ah-jaw: os 2 pontos por lado ficam ao longo do corpo mandibular (anterior mais perto da linha média que o posterior)", () => {
    const set = INJECTION_SET_BY_ID["ah-jaw"];
    const post = set.points.find((p) => p.id === "jaw-post-d")!;
    const ant = set.points.find((p) => p.id === "jaw-ant-d")!;
    const xPost = lms[(post.anchor as { landmarkIndex: number }).landmarkIndex].x;
    const xAnt = lms[(ant.anchor as { landmarkIndex: number }).landmarkIndex].x;
    expect(xAnt).toBeGreaterThan(xPost); // anterior mais perto de x=0.5 (linha média) que o posterior
  });
});

// Regressão CRÍTICA: cada ponto precisa resolver, via o MESMO algoritmo de nearest-centroid
// que o app usa de verdade (limitAt/regionCentroids), pra REGIÃO declarada no seu conjunto
// (`regiaoId`) — senão o profissional arrasta um ponto rotulado "AH mandíbula" e o app sugere
// material/procedimento de outra região (achado real: o landmark 205, usado no
// editor-regions.ts antigo pra "nasolabial", resolvia pra "nasal-ponta" — bug latente
// pré-existente, só ficou visível agora que cada ponto afirma pertencer a 1 procedimento).
// Cobre landmark E offset anchors (resolvidos via `resolveAnchor`, mesma função do editor).
//
// Exceção DOCUMENTADA (não é regressão — é o melhor disponível, ver comentário no arquivo de
// dados): a entrada de fios-mandibula à ESQUERDA (landmark 367) fica numa região vizinha
// ("masseter") por margem estreita — assimetria real do esquema, não erro de escolha de
// landmark. O par à DIREITA (landmark 135) foi corrigido pelo split macro/micro de região
// (2026-07-01) e passou a resolver "mandibula" direto — a exceção antiga pra ele foi
// removida daqui porque deixou de ser real. Se um dia o esquema de região for corrigido de
// novo pro lado esquerdo, esta exceção também deve desaparecer.
const EXCECOES_REGIAO_VIZINHA: Record<string, RegiaoId> = {
  "fios-mandibula:fios-entrada-e": "masseter",
};

describe("cada ponto resolve pra REGIÃO CORRETA via limitAt (nearest-centroid real do app)", () => {
  const centroids = regionCentroids(lms);
  for (const set of INJECTION_POINT_SETS) {
    it(`${set.id}: todos os pontos resolvem pra regiaoId="${set.regiaoId}" (ou exceção documentada)`, () => {
      for (const p of set.points) {
        const resolved0 = resolveAnchor(p.anchor, lms, MM_PER_PX, IMG_W, IMG_H);
        expect(resolved0, `ponto "${p.label}" não resolveu (landmark ausente?)`).not.toBeNull();
        const resolved = limitAt(resolved0!.x0, resolved0!.y0, centroids);
        const key = `${set.id}:${p.id}`;
        const esperado = EXCECOES_REGIAO_VIZINHA[key] ?? set.regiaoId;
        expect(resolved.regiaoId, `ponto "${p.label}" (${key})`).toBe(esperado);
      }
    });
  }
});

// Requisito de segurança explícito (procedimento de MAIOR risco vascular do catálogo: risco
// raro porém grave de oclusão da artéria oftálmica / cegueira): os pontos de ah-rino só podem
// ficar na linha média — nenhum offset lateral, e cada ponto deve ficar a ≤1mm de distância
// real (em mm, via a mesma mmPerPx do resto do arquivo) da linha média verdadeira (x=50% na
// fixture). Um erro de landmark aqui não é só "região errada" — é risco clínico real.
describe("ah-rino: pontos ficam ≤1mm da linha média (requisito de segurança — maior risco vascular)", () => {
  const set = INJECTION_SET_BY_ID["ah-rino"];

  it("nenhum ponto de ah-rino usa offset lateral (só landmark direto na linha média)", () => {
    for (const p of set.points) {
      expect(p.anchor.kind, `ponto "${p.label}" deveria ser "landmark", nunca "offset"`).toBe("landmark");
    }
  });

  it("cada ponto fica a ≤1mm de distância da linha média real (x=50%)", () => {
    for (const p of set.points) {
      const resolved = resolveAnchor(p.anchor, lms, MM_PER_PX, IMG_W, IMG_H)!;
      expect(resolved, `ponto "${p.label}" não resolveu`).not.toBeNull();
      const distMm = Math.abs(resolved.x0 - 0.5) * IMG_W * MM_PER_PX;
      expect(distMm, `ponto "${p.label}" está a ${distMm.toFixed(3)}mm da linha média`).toBeLessThanOrEqual(1);
    }
  });
});
