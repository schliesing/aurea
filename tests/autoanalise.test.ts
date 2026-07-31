import { describe, it, expect } from "vitest";
import type { Landmarks } from "../src/types";
import { LANDMARKS_MULHER } from "../src/data/landmarks-mulher";
import { computeMetrics } from "../src/engine/geometry/metrics";
import { hypothesesFromMetrics } from "../src/engine/suggest/engine";
import {
  montarAnaliseAutomatica,
  ORDEM_REGIOES,
  REGIAO_CATALOGO_PARA_ANATOMICA,
  type RegiaoAnatomica,
} from "../src/engine/suggest/autoanalise";
import { PROCEDURE_CATALOG, PROC_BY_ID } from "../src/data/procedure-catalog";

const enabledDefault = Object.fromEntries(PROCEDURE_CATALOG.map((p) => [p.id, p.enabledDefault]));
const lms: Landmarks = LANDMARKS_MULHER.map(([x, y]) => ({ x: x / 100, y: y / 100, z: 0 }));

function metricsFixture() {
  return computeMetrics(lms, 1000, 1333, "f");
}

describe("montarAnaliseAutomatica — estrutura", () => {
  it("devolve as 7 regiões na ordem exata pedida pelo dono", () => {
    const a = montarAnaliseAutomatica(metricsFixture(), null, enabledDefault);
    expect(a.regioes.map((r) => r.regiao)).toEqual(ORDEM_REGIOES);
    expect(a.regioes.map((r) => r.regiao)).toEqual([
      "testa",
      "periorbital",
      "nariz",
      "malar",
      "mandibula",
      "mento",
      "simetria",
    ]);
  });

  it("cada região tem label e cada item traz métrica/faixa/status/leitura", () => {
    const a = montarAnaliseAutomatica(metricsFixture(), null, enabledDefault);
    for (const sec of a.regioes) {
      expect(sec.label.length).toBeGreaterThan(0);
      for (const it of sec.itens) {
        expect(it.metrica.length).toBeGreaterThan(0);
        expect(it.faixaTexto.length).toBeGreaterThan(0);
        expect(["dentro", "atencao", "fora"]).toContain(it.status);
        expect(it.leitura.length).toBeGreaterThan(0);
      }
    }
  });

  it("sem foto/métricas: estrutura mantém as 7 regiões, sem itens frontais nem plano", () => {
    const a = montarAnaliseAutomatica(null, null, enabledDefault);
    expect(a.regioes.map((r) => r.regiao)).toEqual(ORDEM_REGIOES);
    expect(a.regioes.every((r) => r.itens.length === 0)).toBe(true);
    expect(a.planoSugerido).toHaveLength(0);
    expect(a.resumoFaixas.total).toBe(0);
  });
});

describe("montarAnaliseAutomatica — anti beauty-score (guardrail)", () => {
  const CHAVES_PROIBIDAS = ["score", "indice", "index", "total10", "nota", "nota10", "harmonia", "beleza"];

  it("o objeto serializado NÃO contém nenhuma chave de escore agregado de rosto", () => {
    const a = montarAnaliseAutomatica(metricsFixture(), null, enabledDefault);
    const json = JSON.stringify(a);
    // varre as CHAVES do objeto (não valores/rótulos de texto) recursivamente
    const chaves = new Set<string>();
    const walk = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") {
        for (const k of Object.keys(v as Record<string, unknown>)) {
          chaves.add(k.toLowerCase());
          walk((v as Record<string, unknown>)[k]);
        }
      }
    };
    walk(a);
    for (const proibida of CHAVES_PROIBIDAS) {
      expect(chaves.has(proibida)).toBe(false);
    }
    // sanidade: o relatório existe de fato (não passou vazio)
    expect(json.length).toBeGreaterThan(50);
  });

  it("não existe um campo único de nota/escore no topo nem por região", () => {
    const a = montarAnaliseAutomatica(metricsFixture(), null, enabledDefault);
    for (const proibida of ["score", "nota", "notaRegiao", "harmonia", "beleza", "indice"]) {
      expect(proibida in (a as unknown as Record<string, unknown>)).toBe(false);
      for (const sec of a.regioes) {
        expect(proibida in (sec as unknown as Record<string, unknown>)).toBe(false);
      }
    }
  });
});

describe("montarAnaliseAutomatica — sugestões por região batem com hypothesesFromMetrics", () => {
  it("as sugestões de cada região são exatamente as hipóteses filtradas por aquela região", () => {
    const m = metricsFixture();
    const hips = hypothesesFromMetrics(m, null, enabledDefault);
    const a = montarAnaliseAutomatica(m, null, enabledDefault);

    for (const sec of a.regioes) {
      if (sec.regiao === "simetria") {
        expect(sec.sugestoes).toHaveLength(0); // simetria não recebe procedimentos
        continue;
      }
      const esperado = hips.filter(
        (h) => REGIAO_CATALOGO_PARA_ANATOMICA[PROC_BY_ID[h.id].regiao] === sec.regiao,
      );
      expect(sec.sugestoes.map((h) => h.id).sort()).toEqual(esperado.map((h) => h.id).sort());
    }
  });

  it("a união das sugestões de todas as regiões cobre todas as hipóteses (nada some)", () => {
    const m = metricsFixture();
    const hips = hypothesesFromMetrics(m, null, enabledDefault);
    const a = montarAnaliseAutomatica(m, null, enabledDefault);
    const idsNasRegioes = new Set(a.regioes.flatMap((r) => r.sugestoes.map((h) => h.id)));
    for (const h of hips) expect(idsNasRegioes.has(h.id)).toBe(true);
  });

  it("planoSugerido = hipóteses deduplicadas por procedimento, ordenadas por confiança", () => {
    const m = metricsFixture();
    const a = montarAnaliseAutomatica(m, null, enabledDefault);
    const ids = a.planoSugerido.map((h) => h.id);
    expect(new Set(ids).size).toBe(ids.length); // sem duplicatas
    for (let i = 1; i < a.planoSugerido.length; i++) {
      expect(a.planoSugerido[i - 1].confianca).toBeGreaterThanOrEqual(a.planoSugerido[i].confianca);
    }
  });
});

describe("montarAnaliseAutomatica — resumoFaixas é contagem coerente (não escore)", () => {
  it("dentro + atencao + fora = total de métricas avaliadas", () => {
    const a = montarAnaliseAutomatica(metricsFixture(), null, enabledDefault);
    const { dentro, atencao, fora, total } = a.resumoFaixas;
    expect(dentro + atencao + fora).toBe(total);
  });

  it("o total bate com a contagem manual de itens (excluindo os que requerem perfil)", () => {
    const a = montarAnaliseAutomatica(metricsFixture(), null, enabledDefault);
    const manual = a.regioes
      .flatMap((r) => r.itens)
      .filter((it) => !it.requerPerfil).length;
    expect(a.resumoFaixas.total).toBe(manual);
  });

  it("todas as contagens são inteiros não-negativos", () => {
    const a = montarAnaliseAutomatica(metricsFixture(), null, enabledDefault);
    for (const n of [a.resumoFaixas.dentro, a.resumoFaixas.atencao, a.resumoFaixas.fora, a.resumoFaixas.total]) {
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(0);
    }
  });
});

describe("mapa RegiaoId → região anatômica é total", () => {
  it("todo procedimento do catálogo resolve para uma das 6 regiões anatômicas com procedimento", () => {
    const anatomicas: RegiaoAnatomica[] = ["testa", "periorbital", "nariz", "malar", "mandibula", "mento"];
    for (const p of PROCEDURE_CATALOG) {
      const reg = REGIAO_CATALOGO_PARA_ANATOMICA[p.regiao];
      expect(anatomicas).toContain(reg);
    }
  });
});
