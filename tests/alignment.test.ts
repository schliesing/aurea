import { describe, it, expect } from "vitest";
import { planoHarmonizacao } from "../src/engine/suggest/alignment";
import { faixaHarmonica } from "../src/data/harmonic-norms";
import type { MetricaHarmonica } from "../src/data/harmonic-norms";

const oval = { sexo: "outro" as const, etnia: "nao_informado" as const, formato: "oval" as const };

describe("Modo 1 — planoHarmonizacao (preserva identidade)", () => {
  it("métrica JÁ dentro da faixa não é tocada (delta 0, mantém)", () => {
    const f = faixaHarmonica("bocaLarguraRatio", oval);
    const plano = planoHarmonizacao({ bocaLarguraRatio: f.media }, "outro", "nao_informado", "oval");
    const c = plano.correcoes[0];
    expect(c.dentroDaFaixa).toBe(true);
    expect(c.delta).toBeCloseTo(0, 9);
    expect(c.direcao).toBe("manter");
    expect(plano.metricasForaDaFaixa).toBe(0);
  });

  it("métrica ABAIXO da faixa move-se EXATAMENTE até a borda inferior (mínimo, não além)", () => {
    const f = faixaHarmonica("mentoProjRatio", oval);
    const abaixo = f.min - 0.1;
    const plano = planoHarmonizacao({ mentoProjRatio: abaixo }, "outro", "nao_informado", "oval");
    const c = plano.correcoes[0];
    expect(c.alvo).toBeCloseTo(f.min, 9); // para na BORDA, não na média
    expect(c.direcao).toBe("aumentar");
    expect(c.delta).toBeGreaterThan(0);
    // nunca ultrapassa a média (preserva identidade — não "idealiza")
    expect(c.alvo).toBeLessThan(f.media);
  });

  it("métrica ACIMA da faixa move-se até a borda superior", () => {
    const f = faixaHarmonica("mandibulaAfil", oval);
    const acima = f.max + 0.08;
    const plano = planoHarmonizacao({ mandibulaAfil: acima }, "outro", "nao_informado", "oval");
    const c = plano.correcoes[0];
    expect(c.alvo).toBeCloseTo(f.max, 9);
    expect(c.direcao).toBe("reduzir");
    expect(c.delta).toBeLessThan(0);
  });

  it("saída é por métrica/região, nunca um escore único", () => {
    const plano = planoHarmonizacao(
      { mentoProjRatio: 0.7, narizLarguraRatio: 1.4 }, "outro", "nao_informado", "oval",
    );
    // duas correções, cada uma com sua região — sem campo de 'score global'
    expect(plano.correcoes).toHaveLength(2);
    expect(plano.correcoes.every((c) => typeof c.regiao === "string")).toBe(true);
    expect((plano as unknown as Record<string, unknown>).score).toBeUndefined();
    expect((plano as unknown as Record<string, unknown>).beleza).toBeUndefined();
  });

  it("formato condiciona o alvo: mandíbula larga é harmônica no quadrado, não no oval", () => {
    const larga = 0.95; // bigonial/bizigomático alto
    const noOval = planoHarmonizacao({ mandibulaAfil: larga }, "outro", "nao_informado", "oval").correcoes[0];
    const noQuad = planoHarmonizacao({ mandibulaAfil: larga }, "outro", "nao_informado", "quadrado").correcoes[0];
    // no oval está fora (precisa reduzir); no quadrado está dentro (mantém)
    expect(noOval.dentroDaFaixa).toBe(false);
    expect(noQuad.dentroDaFaixa).toBe(true);
  });

  it("ignora métricas ausentes ou não-finitas (não inventa medida)", () => {
    const plano = planoHarmonizacao(
      { mentoProjRatio: NaN, bocaLarguraRatio: 1.5 }, "outro", "nao_informado", "oval",
    );
    expect(plano.correcoes).toHaveLength(1);
    expect(plano.correcoes[0].metrica).toBe<MetricaHarmonica>("bocaLarguraRatio");
  });
});
