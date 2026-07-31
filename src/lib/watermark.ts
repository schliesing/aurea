// Marca d'água "SIMULAÇÃO — resultado não garantido" GRAVADA NOS PIXELS de qualquer imagem/figura
// que sai do sistema (laudo, snapshot, antes/depois). Sem isto, só existe o selo de UI na tela, que
// NÃO acompanha a imagem se o profissional exportar/printar — e o produto precisa poder ser anunciado
// dentro das regras do CFO/CFBM e da política Meta de antes/depois.
//
// Estratégia anti-crop: o texto se repete na DIAGONAL cobrindo o MIOLO da imagem (não só a borda),
// em padrão de tijolo, mais uma faixa inferior legível com o texto completo. Recortar a borda não
// remove a marca.

/** Texto curto, repetido na diagonal. */
export const WATERMARK_TITLE = "SIMULAÇÃO";
/** Complemento legal, na faixa inferior. */
export const WATERMARK_SUB = "resultado não garantido";

export interface StampOptions {
  /** opacidade do padrão diagonal (0..1). */
  alpha?: number;
  /** cor do texto do padrão diagonal. */
  color?: string;
  /** ângulo de rotação do padrão, em graus (negativo = sobe da esquerda p/ a direita). */
  angleDeg?: number;
  /** desenha a faixa inferior com o texto completo (default true). */
  faixaInferior?: boolean;
}

/**
 * Carimba a marca "SIMULAÇÃO" repetida na diagonal + faixa inferior sobre um contexto 2D,
 * cobrindo toda a área (w×h). Salva/restaura o estado do contexto (não vaza estilo).
 */
export function stampSimulacao(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: StampOptions = {},
): void {
  if (w <= 0 || h <= 0) return;
  const alpha = opts.alpha ?? 0.22;
  const color = opts.color ?? "#ffffff";
  const angle = ((opts.angleDeg ?? -30) * Math.PI) / 180;
  const faixaInferior = opts.faixaInferior ?? true;
  const diag = Math.hypot(w, h);
  const fs = Math.max(14, Math.round(diag * 0.05));

  // Padrão diagonal repetido — cobre o miolo, não só as bordas (difícil remover por crop).
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = Math.max(1, fs * 0.04);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `bold ${fs}px "Helvetica Neue", Arial, sans-serif`;
  ctx.translate(w / 2, h / 2);
  ctx.rotate(angle);
  const stepX = fs * 7.5;
  const stepY = fs * 3;
  for (let y = -diag; y <= diag; y += stepY) {
    // deslocamento alternado por linha → padrão em tijolo (mais difícil de limpar em bloco)
    const offset = (Math.round(y / stepY) % 2) * (stepX / 2);
    for (let x = -diag + offset; x <= diag; x += stepX) {
      ctx.strokeText(WATERMARK_TITLE, x, y);
      ctx.fillText(WATERMARK_TITLE, x, y);
    }
  }
  ctx.restore();

  if (faixaInferior) {
    // Faixa inferior legível com o texto legal completo — reforça a marca diagonal.
    ctx.save();
    const barH = Math.max(fs * 1.3, h * 0.085);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(0, h - barH, w, barH);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const sub = Math.max(11, Math.round(barH * 0.42));
    ctx.font = `600 ${sub}px "Helvetica Neue", Arial, sans-serif`;
    ctx.fillText(`${WATERMARK_TITLE} — ${WATERMARK_SUB}`, w / 2, h - barH / 2);
    ctx.restore();
  }
}

/**
 * Copia `source` (canvas 2D, canvas WebGL com preserveDrawingBuffer, ou imagem já carregada)
 * para um canvas 2D, grava a marca d'água nos pixels e devolve um data URL PNG.
 * Usar antes de qualquer export (toDataURL/toBlob/download/embed em PDF) de imagem que possa
 * ser compartilhada. Se o contexto 2D falhar (raríssimo), devolve a fonte sem carimbo em vez
 * de quebrar o fluxo.
 */
export function stampedImageDataUrl(
  source: HTMLCanvasElement | HTMLImageElement,
  opts?: StampOptions,
): string {
  const w = source instanceof HTMLCanvasElement ? source.width : source.naturalWidth;
  const h = source instanceof HTMLCanvasElement ? source.height : source.naturalHeight;
  const out = document.createElement("canvas");
  out.width = Math.max(1, w);
  out.height = Math.max(1, h);
  const ctx = out.getContext("2d");
  if (!ctx) {
    return source instanceof HTMLCanvasElement ? source.toDataURL("image/png") : "";
  }
  ctx.drawImage(source, 0, 0, out.width, out.height);
  stampSimulacao(ctx, out.width, out.height, opts);
  return out.toDataURL("image/png");
}
