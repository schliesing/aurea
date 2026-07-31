// Heatmap de curvatura: pinta ressaltos (convexo, ex. maçã do rosto/ponta do nariz) e
// sulcos (côncavo, ex. sulco nasolabial/tear-trough) com cores diferentes, calculados via
// geometria diferencial pura sobre o relevo da Profundidade 3D (zero IA, zero licença — ver
// engine/warp/curvature.ts). É um overlay DIAGNÓSTICO opcional (mesmo espírito do
// StressOverlay) — não altera o render base nem a malha de warp, só desenha por cima.

import { useEffect, useRef } from "react";
import type { Landmarks } from "../types";
import { interpolateZ } from "../engine/warp/depth";
import { meanCurvatureGrid, curvatureAt } from "../engine/warp/curvature";
import { makeProjector, type CropRect } from "../lib/viewport-fit";

interface CurvatureOverlayProps {
  landmarks: Landmarks;
  imgW: number;
  imgH: number;
  stageW: number;
  stageH: number;
  crop?: CropRect;
  zoom?: number;
  panX?: number;
  panY?: number;
}

const N = 48; // mesma densidade de grade da Profundidade 3D (WarpCanvas)

export function CurvatureOverlay({
  landmarks,
  imgW,
  imgH,
  stageW,
  stageH,
  crop,
  zoom = 1,
  panX = 0,
  panY = 0,
}: CurvatureOverlayProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || stageW === 0 || stageH === 0 || landmarks.length === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(stageW * dpr);
    canvas.height = Math.round(stageH * dpr);
    canvas.style.width = `${stageW}px`;
    canvas.style.height = `${stageH}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, stageW, stageH);

    // relevo (mesmo mecanismo da Profundidade 3D) + curvatura sobre ele — recalculado só
    // quando os landmarks mudam (efeito roda de novo), não a cada frame de pan/zoom.
    const zGrid = new Float32Array((N + 1) * (N + 1));
    for (let j = 0; j <= N; j++) {
      for (let i = 0; i <= N; i++) {
        zGrid[j * (N + 1) + i] = interpolateZ(landmarks, i / N, j / N);
      }
    }
    const curvGrid = meanCurvatureGrid(zGrid, N);

    const { project } = makeProjector({ stageW, stageH, imgW, imgH, zoom, panX, panY, crop });
    const x0 = crop ? crop.x : 0;
    const y0 = crop ? crop.y : 0;
    const cw = crop ? crop.w : 1;
    const ch = crop ? crop.h : 1;
    const GRID = 44; // resolução do desenho (independente da grade de cálculo N)
    const cellPx = project(x0 + cw / GRID, y0).x - project(x0, y0).x + 1;

    // normaliza magnitude pra cor: threshold pequeno fica transparente (pele lisa), satura
    // num teto plausível pra não estourar cor em ruído numérico de ponta de malha.
    const TETO = 60;
    for (let j = 0; j < GRID; j++) {
      for (let i = 0; i < GRID; i++) {
        const gx = x0 + ((i + 0.5) / GRID) * cw;
        const gy = y0 + ((j + 0.5) / GRID) * ch;
        const h = curvatureAt(curvGrid, N, gx, gy);
        const mag = Math.min(1, Math.abs(h) / TETO);
        if (mag < 0.12) continue; // área plana/pele lisa fica limpa → rosto visível
        const p = project(gx, gy);
        // convexo (ressalto, H<0) = quente/âmbar; côncavo (sulco, H>0) = frio/azul-esverdeado
        const cor = h < 0 ? `rgba(232,168,56,${mag * 0.4})` : `rgba(56,140,196,${mag * 0.4})`;
        ctx.fillStyle = cor;
        ctx.fillRect(p.x - cellPx / 2, p.y - cellPx / 2, cellPx, cellPx);
      }
    }
  }, [landmarks, imgW, imgH, stageW, stageH, crop, zoom, panX, panY]);

  return <canvas ref={ref} className="curvature-overlay" aria-hidden />;
}
