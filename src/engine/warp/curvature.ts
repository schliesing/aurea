// Curvatura discreta de superfície — matemática pura de geometria diferencial, ZERO
// machine learning, ZERO modelo externo, ZERO questão de licença (ver docs/ESTADO.md pra
// pesquisa que motivou isso). Classifica cada ponto da malha de relevo (já usada pela
// Profundidade 3D, ver `depth.ts`) como CONVEXO (ressalto/saliência — maçã do rosto, ponta
// do queixo, dorso nasal) ou CÔNCAVO (sulco/depressão — sulco nasolabial, tear-trough,
// linha de expressão).
//
// Fórmula padrão de curvatura MÉDIA de uma superfície height-field z=f(x,y), via diferenças
// finitas centrais num grid regular (fonte: formulação clássica de 1ª/2ª forma fundamental
// de height field — H = [(1+fy²)fxx − 2·fx·fy·fxy + (1+fx²)fyy] / [2(1+fx²+fy²)^1.5]).
// Aplicável direto porque a grade 49×49 da Profundidade 3D já É um height field regular
// (espaçamento uniforme em UV) — ao contrário da malha esparsa/irregular dos 478 landmarks,
// que precisaria de uma discretização bem mais cara (cotangent-weight Laplacian) pra dar
// resultado confiável.
//
// CONVENÇÃO DE SINAL: a fórmula é aplicada sobre PROFUNDIDADE (`depth = -z`), não sobre o
// `z` bruto do MediaPipe (que usa "menor = mais perto da câmera" — o oposto do intuitivo
// "maior = mais saliente"). Com essa inversão: H < 0 = CONVEXO (ressalto), H > 0 = CÔNCAVO
// (sulco), H ≈ 0 = plano. Verificado com fixtures sintéticas de bump/valley conhecidos
// (ver tests/curvature.test.ts) — não é só "parece plausível", é conferido contra o sinal
// esperado de verdade.
//
// PRÉ-SUAVIZAÇÃO (importante, achado na verificação numérica): o `z` interpolado por IDW
// (`interpolateZ`, depth.ts) é contínuo mas NÃO suave — a 2ª diferença célula-a-célula
// alterna de sinal quase a cada passo (conferido: valores tipo -0.0015,+0.0031,-0.0020,...
// sem padrão espacial coerente). Curvatura precisa de 2ª DERIVADA, que amplifica esse ruído
// dramaticamente — sem suavizar antes, o resultado vira um "xadrez" de ruído em vez de
// destacar sulco/ressalto de verdade (confirmado visualmente, corrigido aqui). Prática
// padrão em estimativa de curvatura sobre dado ruidoso: suavizar ANTES de diferenciar —
// aqui via um blur de caixa separável (3 tap) aplicado algumas vezes sobre a grade.

/** Blur de caixa separável (3-tap, [1,2,1]/4) sobre uma grade regular (n+1)×(n+1), com
 *  clamp-to-edge na borda. `passes` controla o quanto acumula suavização (cada passe é um
 *  blur pequeno; poucas passes já elimina ruído célula-a-célula sem apagar a curvatura
 *  anatômica de verdade, que é uma feição bem mais larga que 1 célula da grade). */
function smoothGrid(grid: Float32Array, n: number, passes: number): Float32Array {
  const size = n + 1;
  let cur = grid;
  const at = (g: Float32Array, i: number, j: number): number => {
    const ci = Math.max(0, Math.min(n, i));
    const cj = Math.max(0, Math.min(n, j));
    return g[cj * size + ci];
  };
  for (let p = 0; p < passes; p++) {
    // horizontal
    const h = new Float32Array(cur.length);
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        h[j * size + i] = (at(cur, i - 1, j) + 2 * at(cur, i, j) + at(cur, i + 1, j)) / 4;
      }
    }
    // vertical
    const v = new Float32Array(cur.length);
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        v[j * size + i] = (at(h, i, j - 1) + 2 * at(h, i, j) + at(h, i, j + 1)) / 4;
      }
    }
    cur = v;
  }
  return cur;
}

/**
 * Curvatura média discreta em cada vértice de um height field regular (n+1)×(n+1).
 * `zGrid` tem o MESMO layout de `WarpCanvas`/`depth.ts` (índice k = j*(n+1)+i, UV = i/n,j/n).
 * `smoothPasses` (default 3) suaviza o campo antes de diferenciar — ver nota de ruído acima;
 * 0 desativa (útil só em teste, pra comparar com/sem suavização).
 */
export function meanCurvatureGrid(zGrid: Float32Array, n: number, smoothPasses = 3): Float32Array {
  const size = n + 1;
  const h = 1 / n;
  const out = new Float32Array(zGrid.length);
  if (zGrid.length === 0 || n <= 0) return out;

  const depth = new Float32Array(zGrid.length);
  for (let k = 0; k < zGrid.length; k++) depth[k] = -zGrid[k];
  const smoothed = smoothPasses > 0 ? smoothGrid(depth, n, smoothPasses) : depth;

  const at = (i: number, j: number): number => {
    const ci = Math.max(0, Math.min(n, i));
    const cj = Math.max(0, Math.min(n, j));
    return smoothed[cj * size + ci];
  };

  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const k = j * size + i;
      const fx = (at(i + 1, j) - at(i - 1, j)) / (2 * h);
      const fy = (at(i, j + 1) - at(i, j - 1)) / (2 * h);
      const fxx = (at(i + 1, j) + at(i - 1, j) - 2 * at(i, j)) / (h * h);
      const fyy = (at(i, j + 1) + at(i, j - 1) - 2 * at(i, j)) / (h * h);
      const fxy = (at(i + 1, j + 1) - at(i - 1, j + 1) - at(i + 1, j - 1) + at(i - 1, j - 1)) / (4 * h * h);
      const denom = 2 * Math.pow(1 + fx * fx + fy * fy, 1.5);
      out[k] = denom === 0 ? 0 : ((1 + fy * fy) * fxx - 2 * fx * fy * fxy + (1 + fx * fx) * fyy) / denom;
    }
  }
  return out;
}

/** Curvatura no UV (x,y) mais próximo da grade (nearest, sem interpolação bilinear — a
 *  grade já é densa o bastante, 49×49, pro overlay visual não precisar de mais suavidade). */
export function curvatureAt(curvGrid: Float32Array, n: number, x: number, y: number): number {
  const size = n + 1;
  const i = Math.max(0, Math.min(n, Math.round(x * n)));
  const j = Math.max(0, Math.min(n, Math.round(y * n)));
  return curvGrid[j * size + i] ?? 0;
}
