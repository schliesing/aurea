// Render do warp via Three.js: uma malha-grade (97×97) cobrindo a imagem inteira,
// texturizada com a foto. Cada vértice é deslocado pelo campo de deformação (forward
// warp de grade densa → sem buracos). O comparador A/B interpola o deslocamento
// (compare 0 = original, 100 = depois). Crisp e 60fps (GPU).
//
// RELEVO 3D (2026-07-06, reescrito após "o rosto escurece/mancha"): o material é SEMPRE
// unlit (MeshBasicMaterial) — a foto renderiza pixel-a-pixel com brilho 100%. O relevo,
// quando ligado, vira SHADING POR VÉRTICE (vertexColors): fator multiplicativo derivado
// do gradiente da profundidade, NORMALIZADO PELA MÉDIA (≈1.0 por construção) e clampado
// — o albedo médio da foto é preservado matematicamente, em vez de depender de calibrar
// luz de cena (a abordagem anterior, MeshStandardMaterial + luz rasante, escurecia ~58%).

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Landmarks, WarpEdit } from "../types";
import { displacementAt, type RegionCentroid } from "../engine/warp/field";
import { interpolateZ } from "../engine/warp/depth";
import { makeProjector, type CropRect } from "../lib/viewport-fit";

/** Teto CONSERVADOR da maior lateral da textura enviada à GPU. Uma foto de celular (4000–
 *  6000px) vira uma textura WebGL gigante que pode estourar o `MAX_TEXTURE_SIZE` do device
 *  (2048 em GPUs fracas / tablets de clínica) e falhar/travar o upload. A ANÁLISE clínica
 *  NÃO perde nada: o MediaPipe reamostra a foto pra ~192×192 internamente, então
 *  landmarks/métricas são idênticos acima de ~1000–1500px — o downscale afeta só a textura
 *  de preview, mantendo nitidez de sobra pro pincel. 2048 é o piso de `MAX_TEXTURE_SIZE` do
 *  WebGL garantido por spec, logo é seguro em QUALQUER device. Quando o renderer reporta um
 *  teto maior (GPU melhor), usamos até 4096 pra preservar mais nitidez sem risco. */
const TEXTURE_MAX_DIM_FLOOR = 2048;
const TEXTURE_MAX_DIM_CEIL = 4096;

/** Intensidade do shading de relevo (fração de variação de brilho antes da normalização). */
const SHADE_AMOUNT = 0.16;
/** Clamp final do fator de shading — nunca escurece/clareia além disso, em nenhum pixel. */
const SHADE_MIN = 0.82;
const SHADE_MAX = 1.18;

/** Dimensões da fonte (image ou canvas), robusto a naturalWidth (img) vs width (canvas). */
function sourceDims(src: HTMLImageElement | HTMLCanvasElement): { w: number; h: number } {
  if (src instanceof HTMLCanvasElement) return { w: src.width, h: src.height };
  return { w: src.naturalWidth, h: src.naturalHeight };
}

/**
 * Devolve uma fonte de textura cuja maior lateral ≤ `maxDim`, preservando a proporção.
 * Se a fonte já couber, devolve-a inalterada (sem cópia — caminho comum, custo zero).
 * Caso contrário, desenha uma versão reduzida em `scratch` (canvas reaproveitado entre
 * chamadas p/ não alocar a cada re-upload de textura) e devolve o próprio `scratch`.
 */
function fitToCap(
  src: HTMLImageElement | HTMLCanvasElement,
  maxDim: number,
  scratch: HTMLCanvasElement,
): HTMLImageElement | HTMLCanvasElement {
  const { w, h } = sourceDims(src);
  const longest = Math.max(w, h);
  if (longest <= maxDim || longest === 0) return src;
  const k = maxDim / longest;
  scratch.width = Math.max(1, Math.round(w * k));
  scratch.height = Math.max(1, Math.round(h * k));
  const sctx = scratch.getContext("2d");
  if (!sctx) return src; // sem 2d context (raríssimo) → melhor a textura grande do que nada
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = "high";
  sctx.clearRect(0, 0, scratch.width, scratch.height);
  sctx.drawImage(src, 0, 0, scratch.width, scratch.height);
  return scratch;
}

interface WarpCanvasProps {
  image: HTMLImageElement;
  /** edições COMMITADAS — o campo denso delas é cacheado (só recalcula quando mudam). */
  edits: WarpEdit[];
  /** rascunho do gesto em andamento (arraste) — somado ao campo cacheado por frame. */
  draft?: WarpEdit | null;
  compare: number; // 0..100
  stageW: number;
  stageH: number;
  crop?: CropRect;
  /** centroides p/ a máscara por região (gating); ausente = sem gating. */
  centroids?: RegionCentroid[];
  zoom?: number;
  panX?: number;
  panY?: number;
  /** canvas da "camada de beleza" (pincel de suavizar) — quando presente, vira a fonte da
   *  textura no lugar de `image`. O warp geométrico não muda (só desloca UV/posição). */
  textureSource?: HTMLCanvasElement;
  /** sobe a cada stroke de suavização — dispara upload da textura pra GPU sem re-fazer
   *  o setup inteiro (evita re-upload em todo frame de arraste geométrico). */
  beautyVersion?: number;
  /** 478 pontos detectados pelo MediaPipe (com z) — base do relevo 3D estático. */
  landmarks?: Landmarks;
  /** liga/desliga o relevo 3D (shading por vértice, albedo preservado). */
  depth3d?: boolean;
}

// 96 segmentos (97×97 vértices): célula ≈ 3,2 mm num rosto real — pincéis finos passam a
// ser representáveis (na grade 49×49 a célula era 6,3 mm e "pincel pequeno" virava tenda).
const N = 96;
const VERTS = (N + 1) * (N + 1);

export function WarpCanvas({
  image,
  edits,
  draft = null,
  compare,
  stageW,
  stageH,
  crop,
  centroids,
  zoom = 1,
  panX = 0,
  panY = 0,
  textureSource,
  beautyVersion = 0,
  landmarks,
  depth3d = false,
}: WarpCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ctx = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.OrthographicCamera;
    geom: THREE.BufferGeometry;
    uv: Float32Array;
    texture: THREE.Texture;
    maxDim: number;
    scratch: HTMLCanvasElement;
  } | null>(null);

  // profundidade interpolada (IDW) por vértice — recalculada só quando landmarks mudam.
  // Alimenta apenas o SHADING (nunca a geometria: a malha fica plana, z=0 — em câmera
  // ortográfica sem luz, z geométrico é invisível; o que se vê é o shading por vértice).
  const zGrid = useMemo(() => {
    if (!depth3d || !landmarks || landmarks.length === 0) return null;
    const grid = new Float32Array(VERTS);
    for (let j = 0; j <= N; j++) {
      for (let i = 0; i <= N; i++) {
        grid[j * (N + 1) + i] = interpolateZ(landmarks, i / N, j / N);
      }
    }
    // 2 passes de suavização 3×3: o IDW alterna sinal em alta frequência (ruído conhecido —
    // ver sulco-detect.ts) e viraria "chuvisco" no shading da grade fina.
    const s = N + 1;
    let src = grid;
    for (let pass = 0; pass < 2; pass++) {
      const dst = new Float32Array(VERTS);
      for (let j = 0; j <= N; j++) {
        for (let i = 0; i <= N; i++) {
          let sum = 0;
          let n = 0;
          for (let dj = -1; dj <= 1; dj++) {
            for (let di = -1; di <= 1; di++) {
              const jj = j + dj;
              const ii = i + di;
              if (jj < 0 || jj > N || ii < 0 || ii > N) continue;
              sum += src[jj * s + ii];
              n++;
            }
          }
          dst[j * s + i] = sum / n;
        }
      }
      src = dst;
    }
    return src;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landmarks, depth3d]);

  // fator de shading por vértice: declive da profundidade na direção da luz, normalizado
  // por escala ROBUSTA (percentil 90 do |declive|) e re-normalizado PELA MÉDIA → o brilho
  // médio da foto é preservado por construção (a falha da abordagem por luz de cena).
  const shadeGrid = useMemo(() => {
    if (!zGrid) return null;
    const s = N + 1;
    const raw = new Float32Array(VERTS);
    const lx = -0.4; // luz de cima-esquerda (mesma convenção de field-realism.depthShadeFactor)
    const ly = -0.6;
    const ln = Math.hypot(lx, ly);
    const mags: number[] = new Array(VERTS);
    for (let j = 0; j <= N; j++) {
      for (let i = 0; i <= N; i++) {
        const k = j * s + i;
        const gx = (zGrid[j * s + Math.min(N, i + 1)] - zGrid[j * s + Math.max(0, i - 1)]) * (N / 2);
        const gy = (zGrid[Math.min(N, j + 1) * s + i] - zGrid[Math.max(0, j - 1) * s + i]) * (N / 2);
        raw[k] = (gx * lx + gy * ly) / ln;
        mags[k] = Math.abs(raw[k]);
      }
    }
    mags.sort((a, b) => a - b);
    const ref = Math.max(1e-6, mags[Math.floor(mags.length * 0.9)]);
    const out = new Float32Array(VERTS);
    let sum = 0;
    for (let k = 0; k < VERTS; k++) {
      const v = 1 + SHADE_AMOUNT * Math.max(-1, Math.min(1, raw[k] / ref));
      out[k] = v;
      sum += v;
    }
    const mean = sum / VERTS;
    for (let k = 0; k < VERTS; k++) {
      out[k] = Math.min(SHADE_MAX, Math.max(SHADE_MIN, out[k] / mean));
    }
    return out;
  }, [zGrid]);

  // campo de deslocamento das edições COMMITADAS, cacheado por vértice — pan/zoom/compare
  // não recomputam nada; durante um arraste só o `draft` (1 edição) é somado por frame.
  const committedField = useMemo(() => {
    const field = new Float32Array(VERTS * 2);
    if (edits.length === 0) return field;
    for (let j = 0; j <= N; j++) {
      for (let i = 0; i <= N; i++) {
        const k = j * (N + 1) + i;
        const { dx, dy } = displacementAt(edits, i / N, j / N, centroids);
        field[k * 2] = dx;
        field[k * 2 + 1] = dy;
      }
    }
    return field;
  }, [edits, centroids]);

  // setup (uma vez por imagem)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(0, 1, 0, 1, -1, 1);

    const positions = new Float32Array(VERTS * 3);
    const uv = new Float32Array(VERTS * 2);
    const colors = new Float32Array(VERTS * 3).fill(1);
    const indices: number[] = [];
    for (let j = 0; j <= N; j++) {
      for (let i = 0; i <= N; i++) {
        const k = j * (N + 1) + i;
        uv[k * 2] = i / N;
        uv[k * 2 + 1] = j / N;
      }
    }
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const a = j * (N + 1) + i;
        const b = a + 1;
        const c = a + (N + 1);
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geom.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geom.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geom.setIndex(indices);

    const deviceMax = renderer.capabilities.maxTextureSize || TEXTURE_MAX_DIM_FLOOR;
    const maxDim = Math.max(TEXTURE_MAX_DIM_FLOOR, Math.min(TEXTURE_MAX_DIM_CEIL, deviceMax));
    const scratch = document.createElement("canvas");

    const texSrc = fitToCap(textureSource ?? image, maxDim, scratch);
    const texture = new THREE.Texture(texSrc);
    texture.flipY = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    // NPOT + textura grande: mipmap é ambíguo (e proibido p/ NPOT no WebGL1). Sem mipmap, o
    // LinearFilter basta pro preview e evita erro/aviso de "texture is not power of 2".
    texture.generateMipmaps = false;
    texture.needsUpdate = true;
    // material SEMPRE unlit: brilho da foto é o da foto. O relevo entra pelos vertex colors.
    const material = new THREE.MeshBasicMaterial({ map: texture, vertexColors: true });
    const mesh = new THREE.Mesh(geom, material);
    scene.add(mesh);

    ctx.current = { renderer, scene, camera, geom, uv, texture, maxDim, scratch };

    return () => {
      geom.dispose();
      material.dispose();
      texture.dispose();
      renderer.dispose();
      ctx.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [image]);

  // shading por vértice (liga/desliga do relevo, nova detecção) — sem recriar cena/material.
  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    const attr = c.geom.getAttribute("color") as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let k = 0; k < VERTS; k++) {
      const v = shadeGrid ? shadeGrid[k] : 1;
      arr[k * 3] = v;
      arr[k * 3 + 1] = v;
      arr[k * 3 + 2] = v;
    }
    attr.needsUpdate = true;
    c.renderer.render(c.scene, c.camera);
  }, [shadeGrid, image]);

  // re-upload da textura pra GPU quando a FONTE muda (camada de beleza pintada ao vivo,
  // ou o comparador trocando beleza↔original) — não a cada frame de arraste geométrico.
  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    const src = textureSource ?? image;
    const capped = fitToCap(src, c.maxDim, c.scratch);
    if (c.texture.image !== capped) c.texture.image = capped;
    c.texture.needsUpdate = true;
    c.renderer.render(c.scene, c.camera);
  }, [beautyVersion, textureSource, image]);

  // render (mudança de edições / rascunho / compare / viewport)
  useEffect(() => {
    const c = ctx.current;
    const canvas = canvasRef.current;
    if (!c || !canvas || stageW === 0 || stageH === 0) return;

    c.renderer.setSize(stageW, stageH, false);
    c.camera.left = 0;
    c.camera.right = stageW;
    c.camera.top = 0;
    c.camera.bottom = stageH;
    c.camera.updateProjectionMatrix();

    const { project } = makeProjector({
      stageW,
      stageH,
      imgW: image.naturalWidth,
      imgH: image.naturalHeight,
      zoom,
      panX,
      panY,
      crop,
    });

    // posição de cada vértice = projeção do ponto já deslocado (campo commitado cacheado +
    // rascunho do gesto em andamento). Malha plana (z=0) — o relevo é shading, não geometria.
    const pos = c.geom.getAttribute("position") as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const f = compare / 100;
    const draftEdits = draft ? [draft] : null;
    for (let k = 0; k < VERTS; k++) {
      const gx = c.uv[k * 2];
      const gy = c.uv[k * 2 + 1];
      let dx = committedField[k * 2];
      let dy = committedField[k * 2 + 1];
      if (draftEdits) {
        const d = displacementAt(draftEdits, gx, gy, centroids);
        dx += d.dx;
        dy += d.dy;
      }
      const sp = project(gx + dx * f, gy + dy * f);
      arr[k * 3] = sp.x;
      arr[k * 3 + 1] = sp.y;
      arr[k * 3 + 2] = 0;
    }
    pos.needsUpdate = true;
    c.geom.computeBoundingSphere();
    c.renderer.render(c.scene, c.camera);
  }, [committedField, draft, compare, stageW, stageH, image, crop, centroids, zoom, panX, panY]);

  return <canvas ref={canvasRef} className="warp-canvas" />;
}
