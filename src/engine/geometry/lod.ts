// Nível de detalhe (LOD) da malha em função do zoom. Macro ↔ micro:
// ao aproximar, o "scan" passa de novo e surgem pontos menores (micro pontos).
// A prioridade é SEMPRE o rosto: a malha entra com transparência e pode ser ocultada.

export type LodLevel = "macro" | "medio" | "micro";

export interface LodConfig {
  level: LodLevel;
  /** desenhar a malha completa (tesselation ~2556 arestas). */
  tesselation: boolean;
  /** desenhar contornos de feição (lábios/olhos/sobrancelhas/oval). */
  contours: boolean;
  /** mostrar todos os 478 vértices (micro pontos) vs só âncoras macro. */
  todosPontos: boolean;
  /** tamanho do ponto (px) e opacidade da malha, ajustados por nível. */
  pointSize: number;
  meshOpacity: number;
}

export function lodForZoom(zoom: number): LodConfig {
  if (zoom < 0.8) {
    return { level: "macro", tesselation: false, contours: true, todosPontos: false, pointSize: 3.2, meshOpacity: 0.22 };
  }
  if (zoom < 2.0) {
    return { level: "medio", tesselation: true, contours: true, todosPontos: true, pointSize: 2.2, meshOpacity: 0.16 };
  }
  return { level: "micro", tesselation: true, contours: true, todosPontos: true, pointSize: 1.6, meshOpacity: 0.12 };
}
