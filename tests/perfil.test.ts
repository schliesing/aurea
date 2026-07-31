import { describe, it, expect } from "vitest";
import type { ProfileLandmarks } from "../src/types";
import { computeAngulosPerfil } from "../src/engine/geometry/angulos-perfil";
import { DEFAULT_PROFILE_POINTS } from "../src/data/profile-defaults";
import { faixaIdeal } from "../src/data/ethnicity-norms";

describe("ângulos de perfil", () => {
  it("com os pontos padrão, calcula 7 ângulos completos e finitos", () => {
    const res = computeAngulosPerfil(DEFAULT_PROFILE_POINTS, "f", "nao_informado");
    expect(res.angulos).toHaveLength(7); // 5 ângulos + Goode + cervicomental
    expect(res.completo).toBe(true);
    for (const a of res.angulos) {
      expect(Number.isFinite(a.valor)).toBe(true);
      expect(a.valor).toBeGreaterThanOrEqual(0);
    }
  });

  it("nasofrontal de pontos em L reto = 90°", () => {
    // glabela=(0,0), nasion=(0,1), pronasale=(1,1) → ângulo no nasion = 90°
    const pts: ProfileLandmarks = [
      { id: "glabela", x: 0, y: 0 },
      { id: "nasion", x: 0, y: 1 },
      { id: "pronasale", x: 1, y: 1 },
    ];
    const res = computeAngulosPerfil(pts, "f", "nao_informado");
    const nf = res.angulos.find((a) => a.id === "nasofrontal")!;
    expect(nf.valor).toBeCloseTo(90, 1);
  });

  it("marca como incompleto e lista faltantes quando pontos não foram colocados", () => {
    const res = computeAngulosPerfil([{ id: "glabela", x: 0.5, y: 0.2 }], "m", "nao_informado");
    expect(res.completo).toBe(false);
    const nasolabial = res.angulos.find((a) => a.id === "nasolabial")!;
    expect(nasolabial.faltam && nasolabial.faltam.length).toBeGreaterThan(0);
    expect(Number.isNaN(nasolabial.valor)).toBe(true);
  });
});

describe("razão de Goode (projeção nasal) + correção de aspect", () => {
  // triângulo 3-4-5 montado em PIXELS de uma foto 300×400, fornecido em coords normalizadas.
  const tri345: ProfileLandmarks = [
    { id: "nasion", x: 100 / 300, y: 100 / 400 },
    { id: "pronasale", x: 130 / 300, y: 140 / 400 },
    { id: "subnasale", x: 100 / 300, y: 200 / 400 },
    { id: "alar", x: 100 / 300, y: 140 / 400 },
  ];

  it("razão = 0.60 quando o aspect (w/h) da foto não-quadrada é informado", () => {
    const g = computeAngulosPerfil(tri345, "f", "nao_informado", 300 / 400).angulos.find((a) => a.id === "goode")!;
    expect(g.unidade).toBe(""); // razão adimensional, não grau
    expect(g.valor).toBeCloseTo(0.6, 2);
  });

  it("sem a correção de aspect a razão sai distorcida (prova que o fix importa)", () => {
    const g = computeAngulosPerfil(tri345, "f", "nao_informado", 1).angulos.find((a) => a.id === "goode")!;
    expect(g.valor).toBeGreaterThan(0.65); // ~0.71 — longe de 0.60
  });
});

describe("ângulo cervicomental", () => {
  it("menton/cervical/garganta em L reto = 90° (vértice no cervical)", () => {
    const pts: ProfileLandmarks = [
      { id: "menton", x: 0.6, y: 0.5 },
      { id: "cervical", x: 0.5, y: 0.5 },
      { id: "garganta", x: 0.5, y: 0.6 },
    ];
    const cm = computeAngulosPerfil(pts, "f", "nao_informado").angulos.find((a) => a.id === "cervicomental")!;
    expect(cm.valor).toBeCloseTo(90, 1);
    expect(cm.unidade).toBe("°");
  });

  it("faixa de referência difere por sexo (f mais aberta que m)", () => {
    expect(faixaIdeal("cervicomental", "f", "nao_informado").min).toBeGreaterThan(
      faixaIdeal("cervicomental", "m", "nao_informado").min,
    );
  });
});

describe("Δ-faixa + procedência (anti beauty-score)", () => {
  it("o resultado de perfil NÃO expõe um escore facial agregado", () => {
    const res = computeAngulosPerfil(DEFAULT_PROFILE_POINTS, "f", "nao_informado");
    for (const proibido of ["score", "indice", "total", "nota10", "harmonia", "beleza"]) {
      expect(proibido in (res as unknown as Record<string, unknown>)).toBe(false);
    }
  });

  it("cada métrica reporta seu PRÓPRIO desvio à faixa (delta por métrica)", () => {
    const res = computeAngulosPerfil(DEFAULT_PROFILE_POINTS, "f", "nao_informado");
    for (const a of res.angulos) {
      expect(a.delta).toBeDefined();
      expect(["abaixo", "dentro", "acima"]).toContain(a.delta!.dir);
    }
  });

  it("a faixa carrega procedência (autor/ano) e ressalva honesta sem dado de etnia", () => {
    const ref = faixaIdeal("nasolabial", "f", "nao_informado");
    expect(ref.fonte.autor.length).toBeGreaterThan(0);
    expect(ref.fonte.ano).toBeGreaterThan(1900);
    expect(ref.fonte.nota).toMatch(/sem dado populacional/);
  });

  it("delta = magnitude do quanto está fora da faixa (0 se dentro)", () => {
    const res = computeAngulosPerfil(DEFAULT_PROFILE_POINTS, "f", "nao_informado");
    for (const a of res.angulos) {
      if (a.delta!.dir === "dentro") expect(a.delta!.mag).toBe(0);
      else expect(a.delta!.mag).toBeGreaterThan(0);
    }
  });
});

describe("faixas por etnia/sexo", () => {
  it("nasolabial difere entre feminino e masculino", () => {
    const f = faixaIdeal("nasolabial", "f", "nao_informado");
    const m = faixaIdeal("nasolabial", "m", "nao_informado");
    expect(f.min).toBeGreaterThan(m.min);
  });

  it("override por etnia é aplicado (east_asian nasofrontal)", () => {
    const base = faixaIdeal("nasofrontal", "f", "nao_informado");
    const ea = faixaIdeal("nasofrontal", "f", "east_asian");
    expect(ea.max).toBeGreaterThan(base.max);
  });
});
