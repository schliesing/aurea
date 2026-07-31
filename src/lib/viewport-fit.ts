// Fonte ÚNICA de coordenadas dos visualizadores. Converte coordenada normalizada da
// imagem [0..1] para pixel na tela do "stage", aplicando RECORTE (crop) + fit (contain)
// + zoom + pan. O recorte aproxima o rosto (menos fundo) sem mexer nos landmarks: eles
// continuam em coords da imagem inteira; o projetor é que enquadra só a região do rosto.

import type { Landmarks } from "../types";

export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const FULL: CropRect = { x: 0, y: 0, w: 1, h: 1 };

export interface FitParams {
  stageW: number;
  stageH: number;
  imgW: number;
  imgH: number;
  zoom: number;
  panX: number;
  panY: number;
  /** região da imagem (normalizada) que deve preencher o stage. Default = imagem inteira. */
  crop?: CropRect;
}

export interface Projector {
  project: (nx: number, ny: number) => { x: number; y: number };
  /** inverso: pixel na tela → coordenada normalizada [0..1] da imagem. */
  unproject: (sx: number, sy: number) => { x: number; y: number };
  /** px (na tela) de 1 unidade normalizada da IMAGEM INTEIRA em x — escala de pontos. */
  scaleX: number;
  baseW: number;
  baseH: number;
}

export function makeProjector(p: FitParams): Projector {
  const crop = p.crop ?? FULL;
  const cw = crop.w > 0 ? crop.w : 1;
  const ch = crop.h > 0 ? crop.h : 1;
  const cropWpx = cw * p.imgW;
  const cropHpx = ch * p.imgH;
  const scaleFit = Math.min(p.stageW / cropWpx, p.stageH / cropHpx) || 1;
  const baseW = cropWpx * scaleFit; // largura exibida do recorte (zoom 1)
  const baseH = cropHpx * scaleFit;
  const ox = (p.stageW - baseW) / 2;
  const oy = (p.stageH - baseH) / 2;
  const cx = p.stageW / 2;
  const cy = p.stageH / 2;

  const project = (nx: number, ny: number) => {
    const fx = (nx - crop.x) / cw; // posição dentro do recorte [0..1]
    const fy = (ny - crop.y) / ch;
    return {
      x: cx + (ox + fx * baseW - cx) * p.zoom + p.panX,
      y: cy + (oy + fy * baseH - cy) * p.zoom + p.panY,
    };
  };
  const unproject = (sx: number, sy: number) => {
    const fx = baseW ? ((sx - p.panX - cx) / p.zoom + cx - ox) / baseW : 0;
    const fy = baseH ? ((sy - p.panY - cy) / p.zoom + cy - oy) / baseH : 0;
    return { x: crop.x + fx * cw, y: crop.y + fy * ch };
  };
  // 1 unidade da imagem inteira (não do recorte) em px → para tamanho de ponto/displacement
  return { project, unproject, scaleX: (baseW / cw) * p.zoom, baseW, baseH };
}

/** Bounding box do rosto a partir dos landmarks, com margens (mais no topo p/ testa/cabelo
 *  não detectada). Usado para o auto-crop: mais rosto, menos fundo. */
export function faceCropRect(lms: Landmarks): CropRect {
  let minx = 1;
  let miny = 1;
  let maxx = 0;
  let maxy = 0;
  for (const l of lms) {
    if (l.x < minx) minx = l.x;
    if (l.x > maxx) maxx = l.x;
    if (l.y < miny) miny = l.y;
    if (l.y > maxy) maxy = l.y;
  }
  const w = maxx - minx;
  const h = maxy - miny;
  if (w <= 0 || h <= 0) return FULL;
  const mTop = h * 0.42; // espaço acima da malha (testa/cabelo não detectado)
  const mBot = h * 0.14;
  const mSide = w * 0.22;
  const x = Math.max(0, minx - mSide);
  const y = Math.max(0, miny - mTop);
  const x2 = Math.min(1, maxx + mSide);
  const y2 = Math.min(1, maxy + mBot);
  return { x, y, w: x2 - x, h: y2 - y };
}
