// Testa a detecção de sulcos pelo relevo 3D e o acoplamento ADITIVO com a predição.
// Fixtures sintéticas: fundo plano (z=0) + um "vale" (z recuado) ao longo da linha nasolabial
// → a severidade nasolabial deve subir e disparar o procedimento ah-nasolabial, que hoje NUNCA
// aparece na análise automática (metricas: []). Sem o parâmetro `sulcos`, a predição é idêntica.

import { describe, it, expect } from "vitest";
import { detectSulcos, sulcoProcedureSeverities } from "../src/engine/warp/sulco-detect";
import { hypothesesFromMetrics } from "../src/engine/suggest/engine";
import { PROCEDURE_CATALOG } from "../src/data/procedure-catalog";
import type { Landmarks } from "../src/types";
import {
  ALAR_DIR, ALAR_ESQ, BOCA_CANTO_DIR, BOCA_CANTO_ESQ,
} from "../src/data/face-landmarks";

// Face sintética: lattice de fundo plano cobrindo [0.15..0.85]² com z=0 (suporte p/ o IDW),
// depois sobrescreve os pontos anatômicos. `grooveZ`>0 recua a linha nasolabial (vale).
function makeFace(grooveZ = 0): Landmarks {
  const lms: Landmarks = Array.from({ length: 478 }, (_, i) => {
    const gx = i % 22, gy = Math.floor(i / 22);
    return { x: 0.15 + (gx / 21) * 0.7, y: 0.15 + ((gy % 22) / 21) * 0.7, z: 0 };
  });
  const set = (idx: number, x: number, y: number, z = 0) => (lms[idx] = { x, y, z });
  // asas do nariz e cantos da boca (posições plausíveis, cada lado)
  set(ALAR_DIR, 0.44, 0.53, grooveZ);
  set(ALAR_ESQ, 0.56, 0.53, grooveZ);
  set(BOCA_CANTO_DIR, 0.42, 0.60, grooveZ);
  set(BOCA_CANTO_ESQ, 0.58, 0.60, grooveZ);
  // pontos intermédios do sulco (reforçam o vale ao longo do segmento)
  if (grooveZ) {
    set(200, 0.43, 0.565, grooveZ);
    set(201, 0.57, 0.565, grooveZ);
  }
  return lms;
}

const enabledAll: Record<string, boolean> = Object.fromEntries(
  PROCEDURE_CATALOG.map((p) => [p.id, true]),
);

describe("detecção de sulcos (relevo 3D) → predição aditiva", () => {
  it("face plana: severidades ~0 (nenhum sulco fantasma)", () => {
    const s = detectSulcos(makeFace(0));
    expect(s.nasolabial).toBeLessThan(0.35);
    expect(s.tearTrough).toBeLessThan(0.35);
  });

  it("vale nasolabial injetado eleva a severidade nasolabial acima do piso", () => {
    const s = detectSulcos(makeFace(0.06));
    expect(s.nasolabial).toBeGreaterThan(0.35);
    // e é o sulco dominante (foi o único injetado)
    expect(s.nasolabial).toBeGreaterThanOrEqual(s.tearTrough);
  });

  it("ah-nasolabial (metricas: []) SÓ aparece quando o relevo dispara — nunca por proporção", () => {
    // sem sulcos: catálogo nunca sugere ah-nasolabial (não há métrica que o dispare)
    const semSulco = hypothesesFromMetrics(null, null, enabledAll);
    expect(semSulco.find((h) => h.id === "ah-nasolabial")).toBeUndefined();
    // com o relevo: aparece
    const sev = sulcoProcedureSeverities(detectSulcos(makeFace(0.06)));
    const comSulco = hypothesesFromMetrics(null, null, enabledAll, sev);
    const naso = comSulco.find((h) => h.id === "ah-nasolabial");
    expect(naso).toBeDefined();
    expect(naso!.confianca).toBeGreaterThan(0.35);
    expect(/relevo|sulco|depress/i.test(naso!.racional)).toBe(true);
  });

  it("COMPATIBILIDADE: sem o parâmetro sulcos, a saída é idêntica", () => {
    const a = hypothesesFromMetrics(null, null, enabledAll);
    const b = hypothesesFromMetrics(null, null, enabledAll, undefined);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("severidade abaixo do piso não injeta procedimento (evita sugestão por ruído)", () => {
    const sev = sulcoProcedureSeverities({ nasolabial: 0.2, tearTrough: 0.1, mentolabial: 0.05 });
    expect(Object.keys(sev)).toHaveLength(0);
  });
});
