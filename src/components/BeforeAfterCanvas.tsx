// Comparador Antes/Depois com a simulação REAL (Fase 3): reusa o WarpCanvas do editor — a mesma
// deformação da harmonização, em 60fps na GPU. O `compare` (0..100) interpola do original (antes)
// ao simulado (depois). Ao montar, faz um AUTO-PLAY suave 0→100 (o "efeito uau" da revelação);
// depois o profissional/paciente controla no slider. Nada aqui é mockup — são os edits do autoSimular.

import { useEffect, useMemo, useRef, useState } from "react";
import type { Landmarks, WarpEdit } from "../types";
import { WarpCanvas } from "./WarpCanvas";
import { regionCentroids } from "../engine/warp/clamps";
import { faceCropRect } from "../lib/viewport-fit";

interface BeforeAfterCanvasProps {
  imageUrl: string;
  landmarks: Landmarks;
  edits: WarpEdit[];
  labelAntes?: string;
  labelDepois?: string;
}

export function BeforeAfterCanvas({
  imageUrl,
  landmarks,
  edits,
  labelAntes = "Antes",
  labelDepois = "Depois",
}: BeforeAfterCanvasProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [stage, setStage] = useState({ w: 0, h: 0 });
  const [compare, setCompare] = useState(0);
  const controladoRef = useRef(false); // true quando o usuário assume o slider (para o auto-play)

  const centroids = useMemo(() => regionCentroids(landmarks), [landmarks]);
  const crop = useMemo(() => faceCropRect(landmarks), [landmarks]);

  // carrega a foto como HTMLImageElement (o WarpCanvas texturiza a partir dele)
  useEffect(() => {
    let vivo = true;
    const image = new Image();
    image.onload = () => vivo && setImg(image);
    image.src = imageUrl;
    return () => {
      vivo = false;
    };
  }, [imageUrl]);

  // mede o palco (o WarpCanvas precisa do tamanho em px)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const medir = () => setStage({ w: el.clientWidth, h: el.clientHeight });
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    medir();
    return () => ro.disconnect();
  }, []);

  // AUTO-PLAY: quando a imagem carrega, revela o "depois" com uma animação suave (easeOutCubic).
  // Para na hora se o usuário mexer no slider.
  useEffect(() => {
    if (!img) return;
    let raf = 0;
    let start = 0;
    const DUR = 1400;
    const ease = (t: number) => 1 - Math.pow(1 - t, 3);
    const tick = (now: number) => {
      if (controladoRef.current) return;
      if (!start) start = now;
      const t = Math.min(1, (now - start) / DUR);
      setCompare(Math.round(ease(t) * 100));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [img]);

  return (
    <div className="ba-wrap">
      <div className="ba-stage" ref={stageRef}>
        {img && stage.w > 0 ? (
          <WarpCanvas
            image={img}
            edits={edits}
            compare={compare}
            stageW={stage.w}
            stageH={stage.h}
            crop={crop}
            centroids={centroids}
            landmarks={landmarks}
            depth3d
          />
        ) : (
          <div className="ba-loading">carregando…</div>
        )}
        <span className="ba-tag ba-tag-antes" style={{ opacity: compare < 50 ? 1 : 0.3 }}>
          {labelAntes}
        </span>
        <span className="ba-tag ba-tag-depois" style={{ opacity: compare >= 50 ? 1 : 0.3 }}>
          {labelDepois}
        </span>
      </div>
      <div className="ba-control">
        <span>{labelAntes}</span>
        <input
          type="range"
          min={0}
          max={100}
          value={compare}
          onPointerDown={() => {
            controladoRef.current = true;
          }}
          onChange={(e) => setCompare(Number(e.target.value))}
          aria-label="Comparar antes e depois"
        />
        <span>{labelDepois}</span>
      </div>
    </div>
  );
}
