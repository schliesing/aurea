// Canvas 2D que desenha, sob a MESMA projeção (fit+zoom+pan): a foto, a malha FACEMESH
// (tesselation + contornos), os 478 pontos (macro/micro por LOD) e as linhas-guia de
// terços/quintos. Crisp em qualquer zoom (redesenha vetorialmente). Prioriza o rosto:
// a malha entra translúcida (opacidade do LOD) e pode ser ocultada.

import { useEffect, useRef, useState } from "react";
import type { Landmarks } from "../types";
import { FACEMESH } from "../data/facemesh-connections";
import {
  TRICHION,
  GLABELA,
  SUBNASALE,
  MENTON,
  FACE_DIR,
  FACE_ESQ,
  OLHO_DIR_CANTO_EXT,
  OLHO_DIR_CANTO_INT,
  OLHO_ESQ_CANTO_INT,
  OLHO_ESQ_CANTO_EXT,
} from "../data/face-landmarks";
import { lodForZoom } from "../engine/geometry/lod";
import { makeProjector, type CropRect } from "../lib/viewport-fit";
import { useUi } from "../store/ui";

interface MeshCanvasProps {
  image: HTMLImageElement;
  landmarks: Landmarks | null;
  stageW: number;
  stageH: number;
  crop?: CropRect;
}

const CONTORNOS = [
  ...FACEMESH.oval,
  ...FACEMESH.lips,
  ...FACEMESH.leftEye,
  ...FACEMESH.rightEye,
  ...FACEMESH.leftBrow,
  ...FACEMESH.rightBrow,
];

// Âncoras macro (pontos maiores visíveis em zoom baixo).
const MACRO = [
  TRICHION, GLABELA, SUBNASALE, MENTON, FACE_DIR, FACE_ESQ,
  OLHO_DIR_CANTO_EXT, OLHO_DIR_CANTO_INT, OLHO_ESQ_CANTO_INT, OLHO_ESQ_CANTO_EXT,
  1, 2, 0, 17, 61, 291, 168, 199,
];

function readRgb(varName: string, fallback: string): string {
  if (typeof document === "undefined") return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  return v || fallback;
}

export function MeshCanvas({ image, landmarks, stageW, stageH, crop }: MeshCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { zoom, panX, panY, showMesh, showTesselation, showThirds, showFifths, showBands, meshOpacity } =
    useUi();

  // "desenho" da malha aresta-a-aresta na 1ª aparição de cada rosto (sensação de processamento).
  const [reveal, setReveal] = useState(1);
  const raf = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!landmarks) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (reduce) {
      setReveal(1);
      return;
    }
    setReveal(0);
    const start = performance.now();
    const dur = 1200;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      setReveal(t);
      if (t < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [landmarks]);

  useEffect(() => {
    const canvas = canvasRef.current;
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

    const { project, scaleX } = makeProjector({
      stageW,
      stageH,
      imgW: image.naturalWidth,
      imgH: image.naturalHeight,
      zoom,
      panX,
      panY,
      crop,
    });

    // foto (canto a canto da imagem; o recorte faz a região do rosto preencher o stage)
    const tl = project(0, 0);
    const br = project(1, 1);
    ctx.drawImage(image, tl.x, tl.y, br.x - tl.x, br.y - tl.y);

    if (!landmarks || !showMesh) return;

    const lod = lodForZoom(zoom);
    const pts = landmarks.map((l) => project(l.x, l.y));
    const meshRgb = readRgb("--mesh", "14,124,107");
    const contourRgb = readRgb("--contour", "22,150,130");
    const pointRgb = readRgb("--mesh-point", "14,124,107");

    // count = quantas arestas já "desenhadas" (reveal anima 0→1 na 1ª aparição)
    const drawEdges = (
      edges: ReadonlyArray<readonly [number, number]>,
      color: string,
      width: number,
      frac = 1,
    ) => {
      const n = frac >= 1 ? edges.length : Math.floor(edges.length * frac);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let e = 0; e < n; e++) {
        const pa = pts[edges[e][0]];
        const pb = pts[edges[e][1]];
        if (!pa || !pb) continue;
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
      }
      ctx.stroke();
    };

    // tesselation (micro-áreas) — translúcida; durante o reveal só desenha a fração já "computada"
    if (showTesselation && lod.tesselation) {
      drawEdges(FACEMESH.tesselation, `rgba(${meshRgb},${lod.meshOpacity * meshOpacity})`, 0.6, reveal);
    }
    // contornos de feição — um pouco mais marcados (entram com a malha já quase completa)
    if (lod.contours) {
      const cOp = Math.min(0.7, 0.5 * meshOpacity + lod.meshOpacity) * Math.max(0, Math.min(1, reveal * 1.4 - 0.4));
      drawEdges(CONTORNOS, `rgba(${contourRgb},${cOp})`, 1.1);
    }

    // pontos (fade-in junto do reveal)
    const indices = lod.todosPontos ? landmarks.map((_, i) => i) : MACRO;
    ctx.fillStyle = `rgba(${pointRgb},${(lod.todosPontos ? 0.7 : 0.9) * reveal})`;
    for (const i of indices) {
      const p = pts[i];
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, lod.pointSize / 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // guias de terços/quintos
    const extentTop = project(landmarks[TRICHION].x, landmarks[TRICHION].y).y;
    const extentBot = project(landmarks[MENTON].x, landmarks[MENTON].y).y;
    const extentL = project(landmarks[FACE_DIR].x, landmarks[FACE_DIR].y).x;
    const extentR = project(landmarks[FACE_ESQ].x, landmarks[FACE_ESQ].y).x;
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;

    const guideOp = Math.max(0, reveal * 1.5 - 0.5); // guias entram quando a malha está ~completa
    if (showThirds) {
      ctx.strokeStyle = `rgba(${contourRgb},${0.55 * guideOp})`;
      for (const idx of [TRICHION, GLABELA, SUBNASALE, MENTON]) {
        const y = project(landmarks[idx].x, landmarks[idx].y).y;
        ctx.beginPath();
        ctx.moveTo(extentL - 8, y);
        ctx.lineTo(extentR + 8, y);
        ctx.stroke();
      }
    }
    if (showFifths) {
      ctx.strokeStyle = `rgba(${meshRgb},${0.5 * guideOp})`;
      for (const idx of [FACE_DIR, OLHO_DIR_CANTO_EXT, OLHO_DIR_CANTO_INT, OLHO_ESQ_CANTO_INT, OLHO_ESQ_CANTO_EXT, FACE_ESQ]) {
        const x = project(landmarks[idx].x, landmarks[idx].y).x;
        ctx.beginPath();
        ctx.moveTo(x, extentTop - 8);
        ctx.lineTo(x, extentBot + 8);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);

    // bandas de referência (terços/quintos IDEAIS) como FAIXA sombreada — onde as divisões
    // "cairiam" numa proporção neoclássica. É faixa de referência, NÃO linha-alvo de "ideal".
    if (showBands && guideOp > 0) {
      ctx.fillStyle = `rgba(${meshRgb},${0.12 * guideOp})`;
      const spanY = extentBot - extentTop;
      const tolY = spanY * 0.04;
      for (const f of [1 / 3, 2 / 3]) {
        const yc = extentTop + spanY * f;
        ctx.fillRect(extentL - 8, yc - tolY, extentR - extentL + 16, tolY * 2);
      }
      const spanX = extentR - extentL;
      const tolX = spanX * 0.04;
      for (const k of [1, 2, 3, 4]) {
        const xc = extentL + spanX * (k / 5);
        ctx.fillRect(xc - tolX, extentTop - 8, tolX * 2, spanY + 16);
      }
    }
    void scaleX;
  }, [
    image,
    landmarks,
    stageW,
    stageH,
    zoom,
    panX,
    panY,
    showMesh,
    showTesselation,
    showThirds,
    showFifths,
    showBands,
    meshOpacity,
    crop,
    reveal,
  ]);

  return <canvas ref={canvasRef} className="mesh-canvas" />;
}
