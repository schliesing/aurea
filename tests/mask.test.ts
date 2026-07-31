import { describe, it, expect } from "vitest";
import type { Landmarks } from "../src/types";
import { LANDMARKS_MULHER } from "../src/data/landmarks-mulher";
import { FACEMESH } from "../src/data/facemesh-connections";
import {
  edgesToRing,
  ringPolygon,
  pointInPolygon,
  isInExclusionZone,
  buildExclusionZones,
  pointInAnyZone,
} from "../src/engine/warp/mask";

// mesma conversão dos outros testes: fixture [x%,y%] (0–100) → normalizado [0..1].
const lms: Landmarks = LANDMARKS_MULHER.map(([x, y]) => ({ x: x / 100, y: y / 100, z: 0 }));

// Índices canônicos MediaPipe úteis pros testes (independem da foto):
const RIGHT_IRIS_CENTER = 468;
const LEFT_IRIS_CENTER = 473;
const LIP_INNER = 13; // borda superior interna do lábio (bem no meio da boca)
// Pontos claramente na BOCHECHA (malar), longe de olho/lábio/sobrancelha:
const CHEEK_RIGHT = 205;
const CHEEK_LEFT = 425;

describe("edgesToRing — encadeia arestas [a,b] num anel ordenado", () => {
  it("olho direito: fecha um anel com todos os 16 índices únicos do contorno", () => {
    const ring = edgesToRing(FACEMESH.rightEye);
    expect(ring.length).toBe(16);
    expect(new Set(ring).size).toBe(ring.length); // sem repetição
    // cada índice do anel aparece em alguma aresta do contorno original
    const nodes = new Set(FACEMESH.rightEye.flat());
    for (const i of ring) expect(nodes.has(i)).toBe(true);
  });

  it("olho esquerdo: anel de 16 índices, primeiro nó = início da primeira aresta", () => {
    const ring = edgesToRing(FACEMESH.leftEye);
    expect(ring.length).toBe(16);
    expect(ring[0]).toBe(FACEMESH.leftEye[0][0]);
  });

  it("índices consecutivos do anel são vizinhos por uma aresta real do contorno", () => {
    const ring = edgesToRing(FACEMESH.rightEye);
    const edgeSet = new Set(FACEMESH.rightEye.map(([a, b]) => (a < b ? `${a}:${b}` : `${b}:${a}`)));
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i];
      const b = ring[(i + 1) % ring.length];
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      expect(edgeSet.has(key)).toBe(true);
    }
  });

  it("lista vazia devolve anel vazio (nunca quebra)", () => {
    expect(edgesToRing([])).toEqual([]);
  });
});

describe("pointInPolygon — ray casting", () => {
  const square = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];
  it("ponto no centro do quadrado está dentro", () => {
    expect(pointInPolygon(0.5, 0.5, square)).toBe(true);
  });
  it("ponto fora do quadrado está fora", () => {
    expect(pointInPolygon(1.5, 0.5, square)).toBe(false);
  });
  it("polígono degenerado (<3 vértices) nunca contém nada", () => {
    expect(pointInPolygon(0.5, 0.5, [{ x: 0, y: 0 }, { x: 1, y: 1 }])).toBe(false);
  });
});

describe("ringPolygon — dilatação a partir do centroide protege a borda", () => {
  it("expand>0 empurra cada vértice pra FORA (mais longe do centroide)", () => {
    const ring = edgesToRing(FACEMESH.rightEye);
    const strict = ringPolygon(ring, lms, 0);
    const dilated = ringPolygon(ring, lms, 0.15);
    // centroide comum (dilatação preserva o centroide)
    const cx = strict.reduce((s, p) => s + p.x, 0) / strict.length;
    const cy = strict.reduce((s, p) => s + p.y, 0) / strict.length;
    for (let i = 0; i < strict.length; i++) {
      const dStrict = Math.hypot(strict[i].x - cx, strict[i].y - cy);
      const dDil = Math.hypot(dilated[i].x - cx, dilated[i].y - cy);
      expect(dDil).toBeGreaterThan(dStrict);
    }
  });
});

// Requisito clínico central da Feature: o pincel de suavizar NUNCA pode borrar olho/lábio.
describe("isInExclusionZone — protege olho/lábio/sobrancelha, libera a pele", () => {
  it("centro da íris DIREITA cai dentro de uma zona de exclusão (true)", () => {
    expect(isInExclusionZone(lms[RIGHT_IRIS_CENTER].x, lms[RIGHT_IRIS_CENTER].y, lms)).toBe(true);
  });

  it("centro da íris ESQUERDA cai dentro de uma zona de exclusão (true)", () => {
    expect(isInExclusionZone(lms[LEFT_IRIS_CENTER].x, lms[LEFT_IRIS_CENTER].y, lms)).toBe(true);
  });

  it("centro do LÁBIO cai dentro de uma zona de exclusão (true)", () => {
    expect(isInExclusionZone(lms[LIP_INNER].x, lms[LIP_INNER].y, lms)).toBe(true);
  });

  it("ponto claramente na BOCHECHA (direita) fica FORA (false)", () => {
    expect(isInExclusionZone(lms[CHEEK_RIGHT].x, lms[CHEEK_RIGHT].y, lms)).toBe(false);
  });

  it("ponto claramente na BOCHECHA (esquerda) fica FORA (false)", () => {
    expect(isInExclusionZone(lms[CHEEK_LEFT].x, lms[CHEEK_LEFT].y, lms)).toBe(false);
  });

  it("média do contorno do olho (centro geométrico) é protegida", () => {
    const ring = edgesToRing(FACEMESH.rightEye);
    const cx = ring.reduce((s, i) => s + lms[i].x, 0) / ring.length;
    const cy = ring.reduce((s, i) => s + lms[i].y, 0) / ring.length;
    expect(isInExclusionZone(cx, cy, lms)).toBe(true);
  });
});

describe("buildExclusionZones / pointInAnyZone — hot path do pincel", () => {
  it("por padrão inclui olhos, lábios E sobrancelhas (5 zonas)", () => {
    const zones = buildExclusionZones(lms);
    expect(zones.map((z) => z.zone).sort()).toEqual(
      ["leftBrow", "leftEye", "lips", "rightBrow", "rightEye"].sort(),
    );
  });

  it("includeBrows=false remove as sobrancelhas (3 zonas)", () => {
    const zones = buildExclusionZones(lms, { includeBrows: false });
    expect(zones.map((z) => z.zone).sort()).toEqual(["leftEye", "lips", "rightEye"].sort());
  });

  it("pointInAnyZone concorda com isInExclusionZone (mesma decisão)", () => {
    const zones = buildExclusionZones(lms);
    const p = lms[LEFT_IRIS_CENTER];
    expect(pointInAnyZone(p.x, p.y, zones)).toBe(isInExclusionZone(p.x, p.y, lms));
    const cheek = lms[CHEEK_RIGHT];
    expect(pointInAnyZone(cheek.x, cheek.y, zones)).toBe(false);
  });
});
