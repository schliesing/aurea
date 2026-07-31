// Camada de beleza (pincel de suavizar): opera em PIXEL, não na malha geométrica — é
// ortogonal ao warp (que só desloca coordenadas UV, nunca lê conteúdo de pixel). Cada dab
// lê SEMPRE da cópia ORIGINAL intocada e escreve no canvas de trabalho, o que evita
// acumular blur-sobre-blur em passadas repetidas no mesmo pixel (double-softening).
//
// Mesma filosofia de `clamps.ts`/`DOSE_CAP`/`J_MIN`: teto rígido pra nunca deixar o efeito
// virar implausível — pele suaviza, nunca vira "plástico"/apagada.

import type { Landmarks, SmoothStroke } from "../../types";
import { buildExclusionZones, type Pt } from "./mask";

/** Raio máximo do pincel, normalizado [0..1] da LARGURA da imagem (mesma convenção de
 *  `radius` em field.ts/clamps.ts) — no teto do slider "Pincel" já existente no editor. */
export const SMOOTH_MAX_RADIUS_NORM = 0.12;
/** Fração do RAIO (em px) usada como blur. 2026-07-06 (feedback do Rafa: "suavizar não faz
 *  nada"): o blur antes era FIXO em 8px — numa foto de celular de ~3000px, ainda reduzida
 *  pra caber na tela, isso vira ~1px na tela = imperceptível. Agora escala com o raio do
 *  pincel (e portanto com a resolução), então o efeito aparece de verdade. */
export const SMOOTH_BLUR_FRACTION = 0.18;
/** Teto de segurança do blur (px) — nunca deixa virar "borrão" que apaga a pele. */
export const SMOOTH_MAX_BLUR_PX = 40;
/** Opacidade máxima do blend — nunca 100% (nunca vira liso/apagado). */
export const SMOOTH_MAX_INTENSITY = 0.7;

export interface SmoothParams {
  radiusPx: number;
  blurPx: number;
  intensity: number;
}

/** Clampa raio/intensidade aos tetos de plausibilidade e converte o raio pra pixel. */
export function clampSmoothParams(radiusNorm: number, intensity: number, imgWidthPx: number): SmoothParams {
  const rNorm = Math.min(SMOOTH_MAX_RADIUS_NORM, Math.max(0.01, radiusNorm));
  const radiusPx = rNorm * imgWidthPx;
  const i = Math.min(SMOOTH_MAX_INTENSITY, Math.max(0, intensity));
  // blur proporcional ao raio (px reais da imagem) → visível em qualquer resolução, com
  // piso (nunca zero) e teto de segurança (nunca "borrão").
  const blurPx = Math.min(SMOOTH_MAX_BLUR_PX, Math.max(2, radiusPx * SMOOTH_BLUR_FRACTION));
  return { radiusPx, blurPx, intensity: i };
}

/** Zona de exclusão já convertida pra PIXEL da imagem (polígono fechado). Pré-calculada 1×
 *  por rebuild (não por dab) — o pincel testa milhares de pixels, reconstruir por dab seria caro. */
interface PixelZone {
  poly: Array<{ x: number; y: number }>;
}

/** Converte os polígonos de exclusão (normalizados [0..1]) para PIXEL da imagem. */
function zonesToPixels(zones: Array<{ poly: Pt[] }>, imgWidthPx: number, imgHeightPx: number): PixelZone[] {
  return zones.map((z) => ({
    poly: z.poly.map((pt) => ({ x: pt.x * imgWidthPx, y: pt.y * imgHeightPx })),
  }));
}

/** Aplica UM dab de suavização no canvas de trabalho, no ponto (cx,cy) em PIXEL. Lê o blur
 *  da imagem ORIGINAL (nunca do work) e mistura com máscara radial (falloff cosseno, mesma
 *  curva de `falloff()` em field.ts) pra não deixar borda dura. Se `zones` for passado, os
 *  pixels dentro de olho/lábio/sobrancelha são ZERADOS (alpha=0) — proteção por construção
 *  pra não borrar cílio/vermelhão/pelo (aparência "photoshopada" que desqualifica o laudo). */
function applySmoothDab(
  work: HTMLCanvasElement,
  original: HTMLCanvasElement,
  cx: number,
  cy: number,
  p: SmoothParams,
  zones?: PixelZone[],
): void {
  const wctx = work.getContext("2d");
  if (!wctx || p.radiusPx <= 0) return;

  const r = p.radiusPx;
  const sx = Math.max(0, Math.floor(cx - r));
  const sy = Math.max(0, Math.floor(cy - r));
  const sw = Math.min(original.width - sx, Math.ceil(r * 2));
  const sh = Math.min(original.height - sy, Math.ceil(r * 2));
  if (sw <= 0 || sh <= 0) return;

  const dab = document.createElement("canvas");
  dab.width = sw;
  dab.height = sh;
  const dctx = dab.getContext("2d");
  if (!dctx) return;

  dctx.filter = `blur(${p.blurPx}px)`;
  dctx.drawImage(original, sx, sy, sw, sh, 0, 0, sw, sh);
  dctx.filter = "none";

  // máscara radial local (coordenadas relativas ao dab) — aproxima o falloff cosseno com
  // 5 paradas, mesma curva usada nos warps geométricos, pra consistência visual entre ferramentas.
  dctx.globalCompositeOperation = "destination-in";
  const grad = dctx.createRadialGradient(cx - sx, cy - sy, 0, cx - sx, cy - sy, r);
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const alpha = 0.5 * (1 + Math.cos(Math.PI * t)) * p.intensity;
    grad.addColorStop(t, `rgba(0,0,0,${alpha})`);
  }
  dctx.fillStyle = grad;
  dctx.fillRect(0, 0, sw, sh);

  // recorta as zonas de exclusão: `destination-out` zera o alpha onde o polígono cobre o dab
  // (feito DEPOIS da máscara radial → nada da feição protegida sobrevive, mesmo no centro do dab).
  if (zones && zones.length > 0) {
    dctx.globalCompositeOperation = "destination-out";
    dctx.fillStyle = "rgba(0,0,0,1)";
    for (const z of zones) {
      if (z.poly.length < 3) continue;
      dctx.beginPath();
      dctx.moveTo(z.poly[0].x - sx, z.poly[0].y - sy);
      for (let i = 1; i < z.poly.length; i++) dctx.lineTo(z.poly[i].x - sx, z.poly[i].y - sy);
      dctx.closePath();
      dctx.fill();
    }
  }
  dctx.globalCompositeOperation = "source-over";

  wctx.drawImage(dab, sx, sy);
}

/** Aplica UM dab AO VIVO durante o arraste do pincel (feedback imediato, estilo Photoshop).
 *  Lê da original e escreve no work — como cada dab lê SEMPRE da original, o resultado do
 *  preview converge com o replay do commit (rebuildBeautyLayer), sem double-softening.
 *  Coordenadas normalizadas [0..1] no espaço da imagem. */
export function applySmoothDabLive(
  work: HTMLCanvasElement,
  original: HTMLCanvasElement,
  xNorm: number,
  yNorm: number,
  radiusNorm: number,
  intensity: number,
  imgWidthPx: number,
  imgHeightPx: number,
  landmarks?: Landmarks,
): void {
  const p = clampSmoothParams(radiusNorm, intensity, imgWidthPx);
  const zones =
    landmarks && landmarks.length > 0
      ? zonesToPixels(buildExclusionZones(landmarks), imgWidthPx, imgHeightPx)
      : undefined;
  applySmoothDab(work, original, xNorm * imgWidthPx, yNorm * imgHeightPx, p, zones);
}

/** Reconstrói o canvas de trabalho DO ZERO: cópia da original + replay de todos os traços
 *  na ordem — mesmo princípio do lado geométrico (recalcula da fonte da verdade, nunca muta
 *  em cima). Undo/redo funcionam de graça: bastam os `strokes` restantes em `edits`.
 *  Com `landmarks`, protege olho/lábio/sobrancelha (máscara de exclusão LIGADA por padrão —
 *  é sempre correto pra ferramenta clínica não borrar essas feições). Sem landmarks, o
 *  comportamento é idêntico ao anterior (sem proteção). */
export function rebuildBeautyLayer(
  work: HTMLCanvasElement,
  original: HTMLCanvasElement,
  strokes: SmoothStroke[],
  imgWidthPx: number,
  imgHeightPx: number,
  landmarks?: Landmarks,
): void {
  const ctx = work.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, work.width, work.height);
  ctx.drawImage(original, 0, 0);
  // zonas de exclusão calculadas 1× (os polígonos não mudam entre dabs) e convertidas p/ pixel.
  const zones =
    landmarks && landmarks.length > 0
      ? zonesToPixels(buildExclusionZones(landmarks), imgWidthPx, imgHeightPx)
      : undefined;
  for (const s of strokes) {
    const p = clampSmoothParams(s.radiusNorm, s.intensity, imgWidthPx);
    for (const pt of s.path) applySmoothDab(work, original, pt.x * imgWidthPx, pt.y * imgHeightPx, p, zones);
  }
}
