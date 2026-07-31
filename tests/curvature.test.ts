import { describe, it, expect } from "vitest";
import { meanCurvatureGrid, curvatureAt } from "../src/engine/warp/curvature";

const N = 48;
const SIZE = N + 1;

/** Constrói um zGrid sintético a partir de f(x,y,i,j) em UV [0,1] + índices de grade, no
 *  MESMO layout usado por WarpCanvas/depth.ts (k = j*(N+1)+i). `z` é o valor bruto do
 *  MediaPipe (menor = mais perto da câmera = mais saliente) — por isso funções
 *  "protuberância" usam sinal negativo. `i,j` (índices inteiros) são passados à parte pra
 *  testes que precisam alternar célula a célula sem depender de arredondamento de x/y. */
function buildGrid(f: (x: number, y: number, i: number, j: number) => number): Float32Array {
  const grid = new Float32Array(SIZE * SIZE);
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      grid[j * SIZE + i] = f(i / N, j / N, i, j);
    }
  }
  return grid;
}

describe("meanCurvatureGrid — convenção de sinal (H<0 convexo/ressalto, H>0 côncavo/sulco)", () => {
  it("plano perfeitamente flat dá curvatura ~0 em todo lugar", () => {
    const grid = buildGrid(() => 0);
    const curv = meanCurvatureGrid(grid, N);
    for (let k = 0; k < curv.length; k++) expect(curv[k]).toBeCloseTo(0, 6);
  });

  it("bump convexo (protuberância, ex. maçã do rosto/ponta do nariz) dá curvatura NEGATIVA no centro", () => {
    // z do MediaPipe: menor = mais perto da câmera. Uma "protuberância" real tem z NEGATIVO
    // no centro (mais perto) e sobe (mais longe) pras bordas — paraboloide côncavo em z.
    const grid = buildGrid((x, y) => {
      const dx = x - 0.5;
      const dy = y - 0.5;
      return -0.1 * (1 - (dx * dx + dy * dy) * 4);
    });
    const curv = meanCurvatureGrid(grid, N);
    const centro = curvatureAt(curv, N, 0.5, 0.5);
    expect(centro).toBeLessThan(-0.01);
  });

  it("valley côncavo (depressão, ex. sulco nasolabial/tear-trough) dá curvatura POSITIVA no centro", () => {
    // Oposto do bump: z do MediaPipe MAIOR (mais longe) no centro, menor nas bordas.
    const grid = buildGrid((x, y) => {
      const dx = x - 0.5;
      const dy = y - 0.5;
      return 0.1 * (1 - (dx * dx + dy * dy) * 4);
    });
    const curv = meanCurvatureGrid(grid, N);
    const centro = curvatureAt(curv, N, 0.5, 0.5);
    expect(centro).toBeGreaterThan(0.01);
  });

  it("magnitude escala com a amplitude do relevo (bump mais acentuado = |H| maior)", () => {
    const raso = buildGrid((x, y) => -0.02 * (1 - ((x - 0.5) ** 2 + (y - 0.5) ** 2) * 4));
    const acentuado = buildGrid((x, y) => -0.1 * (1 - ((x - 0.5) ** 2 + (y - 0.5) ** 2) * 4));
    const hRaso = Math.abs(curvatureAt(meanCurvatureGrid(raso, N), N, 0.5, 0.5));
    const hAcentuado = Math.abs(curvatureAt(meanCurvatureGrid(acentuado, N), N, 0.5, 0.5));
    expect(hAcentuado).toBeGreaterThan(hRaso);
  });

  it("grid vazio ou n<=0 não quebra (devolve array vazio, sem NaN)", () => {
    expect(meanCurvatureGrid(new Float32Array(0), 48)).toHaveLength(0);
    expect(meanCurvatureGrid(new Float32Array(10), 0)).toHaveLength(10);
  });

  it("bordas não geram NaN/Infinity (clamp-to-edge)", () => {
    const grid = buildGrid((x, y) => -0.05 * Math.sin(x * Math.PI) * Math.sin(y * Math.PI));
    const curv = meanCurvatureGrid(grid, N);
    for (let k = 0; k < curv.length; k++) {
      expect(Number.isFinite(curv[k])).toBe(true);
    }
  });
});

describe("suavização (achado real: z do IDW não é suave o bastante pra 2ª derivada)", () => {
  it("sem suavizar (smoothPasses=0), ruído célula-a-célula produz curvatura com sinal instável (não é um bump limpo)", () => {
    // bump largo (feição real) + ruído alto-frequência célula-a-célula (o que o IDW produz
    // de verdade — ver docs/ESTADO.md). Sem suavização, a segunda derivada amplifica o
    // ruído e o sinal de curvatura NÃO fica coerente com o bump: o valor bruto no centro é
    // dominado pelo ruído, não pela forma larga.
    const grid = buildGrid((x, y, i, j) => {
      const dx = x - 0.5;
      const dy = y - 0.5;
      const bump = -0.05 * (1 - (dx * dx + dy * dy) * 4);
      const ruido = 0.004 * ((i + j) % 2 === 0 ? 1 : -1); // alterna célula a célula
      return bump + ruido;
    });
    const semSuavizar = meanCurvatureGrid(grid, N, 0);
    const comSuavizar = meanCurvatureGrid(grid, N, 3);
    // com suavização, o centro fica claramente convexo (H<0) e com margem folgada
    expect(curvatureAt(comSuavizar, N, 0.5, 0.5)).toBeLessThan(-0.01);
    // sem suavizar, o valor no centro fica desproporcionalmente maior em módulo (dominado
    // pelo ruído célula-a-célula, não pela forma larga do bump) — típico de derivada de
    // sinal ruidoso, bem diferente do valor "limpo" com suavização.
    const bruto = Math.abs(curvatureAt(semSuavizar, N, 0.5, 0.5));
    const limpo = Math.abs(curvatureAt(comSuavizar, N, 0.5, 0.5));
    expect(bruto).toBeGreaterThan(limpo * 3);
  });

  it("suavização preserva o sinal do bump/valley largo (não é só \"borra tudo\")", () => {
    const bump = buildGrid((x, y) => -0.1 * (1 - ((x - 0.5) ** 2 + (y - 0.5) ** 2) * 4));
    const valley = buildGrid((x, y) => 0.1 * (1 - ((x - 0.5) ** 2 + (y - 0.5) ** 2) * 4));
    expect(curvatureAt(meanCurvatureGrid(bump, N, 3), N, 0.5, 0.5)).toBeLessThan(0);
    expect(curvatureAt(meanCurvatureGrid(valley, N, 3), N, 0.5, 0.5)).toBeGreaterThan(0);
  });
});

describe("curvatureAt", () => {
  it("nearest-neighbor: devolve o valor do vértice da grade mais próximo do UV pedido", () => {
    const grid = buildGrid((x, y) => -0.1 * (1 - ((x - 0.5) ** 2 + (y - 0.5) ** 2) * 4));
    const curv = meanCurvatureGrid(grid, N);
    // exatamente no centro da grade (vértice real) vs. um pouco deslocado (mesmo vértice via round)
    expect(curvatureAt(curv, N, 0.5, 0.5)).toBeCloseTo(curvatureAt(curv, N, 0.5 + 1e-4, 0.5), 6);
  });

  it("clamp fora do range [0,1] não quebra", () => {
    const grid = buildGrid(() => 0);
    const curv = meanCurvatureGrid(grid, N);
    expect(Number.isFinite(curvatureAt(curv, N, -0.5, 1.5))).toBe(true);
  });
});
