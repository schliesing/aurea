// Heatmap de "estresse" da malha: amostra o determinante do Jacobiano do campo de
// deformação numa grade e pinta de vermelho translúcido só onde a simulação está sendo
// MUITO esticada (perto do piso anti-dobra). É plausibilidade GEOMÉTRICA da simulação —
// NÃO é nota de qualidade do rosto. Áreas sem deformação ficam transparentes (rosto pleno).

import { useEffect, useRef } from "react";
import type { WarpEdit } from "../types";
import { makeProjector, type CropRect } from "../lib/viewport-fit";
import { jacobianDet, J_MIN } from "../engine/warp/jacobian";

interface StressOverlayProps {
  imgW: number;
  imgH: number;
  stageW: number;
  stageH: number;
  edits: WarpEdit[];
  crop?: CropRect;
  zoom?: number;
  panX?: number;
  panY?: number;
}

export function StressOverlay({
  imgW,
  imgH,
  stageW,
  stageH,
  edits,
  crop,
  zoom = 1,
  panX = 0,
  panY = 0,
}: StressOverlayProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || stageW === 0 || stageH === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(stageW * dpr);
    canvas.height = Math.round(stageH * dpr);
    canvas.style.width = `${stageW}px`;
    canvas.style.height = `${stageH}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, stageW, stageH);
    if (edits.length === 0) return;

    const { project } = makeProjector({ stageW, stageH, imgW, imgH, zoom, panX, panY, crop });
    const x0 = crop ? crop.x : 0;
    const y0 = crop ? crop.y : 0;
    const cw = crop ? crop.w : 1;
    const ch = crop ? crop.h : 1;
    const N = 44;
    const cellPx = project(x0 + cw / N, y0).x - project(x0, y0).x + 1;

    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const gx = x0 + ((i + 0.5) / N) * cw;
        const gy = y0 + ((j + 0.5) / N) * ch;
        const det = jacobianDet(edits, gx, gy);
        const sev = Math.abs(1 - det) / (1 - J_MIN); // 0 = sem deformação; 1 = no piso anti-dobra
        if (sev < 0.18) continue; // áreas tranquilas ficam limpas → rosto visível
        const p = project(gx, gy);
        ctx.fillStyle = `rgba(228,72,56,${Math.min(0.5, sev * 0.42)})`;
        ctx.fillRect(p.x - cellPx / 2, p.y - cellPx / 2, cellPx, cellPx);
      }
    }
  }, [imgW, imgH, stageW, stageH, edits, crop, zoom, panX, panY]);

  return <canvas ref={ref} className="stress-overlay" aria-hidden />;
}
