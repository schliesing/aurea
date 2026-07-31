// Visualizador de uma vista (frontal ou perfil): stage com foto + malha + rótulos,
// zoom/pan sincronizados (via store), badges de qualidade/título, avisos de pose e
// estado de "sem rosto" (perfil real → ajuste manual chega na F2). Sweep de scan.

import { useEffect, useRef, useState } from "react";
import type { ViewState } from "../store/session";
import { useUi } from "../store/ui";
import { faceCropRect } from "../lib/viewport-fit";
import { MeshCanvas } from "./MeshCanvas";
import { MeasureLabels } from "./MeasureLabels";
import { ProfileLandmarkEditor } from "./ProfileLandmarkEditor";

/** Em foto de PERFIL real o MediaPipe às vezes "detecta" um rosto com landmarks
 *  colapsados (yaw extremo) — desenhar a malha frontal em cima vira um bolo de pontos
 *  que esconde o rosto. A vista de perfil trabalha por pontos cefalométricos. */
function meshInvalidaNoPerfil(view: ViewState, editable: boolean): boolean {
  return editable && !!view.detect && !view.detect.pose.confiavel;
}

interface FaceViewerProps {
  view: ViewState;
  title: string;
  /** vista de perfil → habilita o editor manual de pontos cefalométricos. */
  editable?: boolean;
}

export function FaceViewer({ view, title, editable = false }: FaceViewerProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState({ w: 0, h: 0 });
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const { zoom, panX, panY, scanning, profileEditing, focusMode, setZoom, set, resetViewport, setFocusMode, toggleProfileEditing } =
    useUi();
  const drag = useRef<{ x: number; y: number } | null>(null);
  // abre o modo "pontos de perfil" automaticamente 1× por foto quando a malha frontal
  // não serve (perfil real) — o usuário pode ocultar depois pelo botão.
  const autoPointsFor = useRef<string | null>(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setStage({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setStage({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!view.imageUrl) {
      setImg(null);
      return;
    }
    const image = new Image();
    image.onload = () => setImg(image);
    image.src = view.imageUrl;
  }, [view.imageUrl]);

  const onWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    setZoom(zoom * factor);
  };
  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX - panX, y: e.clientY - panY };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    set({ panX: e.clientX - drag.current.x, panY: e.clientY - drag.current.y });
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  const hasFace = view.status === "pronta" && view.detect;
  const aviso = view.detect?.pose.aviso;
  const perfilPorPontos = meshInvalidaNoPerfil(view, editable) || (editable && view.status === "sem-rosto");
  const showEditor = editable && !!img && profileEditing;
  const crop = hasFace ? faceCropRect(view.detect!.landmarks) : undefined;
  // malha/rótulos frontais só quando os landmarks têm validade (nunca sobre perfil real)
  const meshLandmarks = hasFace && !meshInvalidaNoPerfil(view, editable) ? view.detect!.landmarks : null;

  useEffect(() => {
    if (!editable || !view.imageUrl || !perfilPorPontos) return;
    if (autoPointsFor.current === view.imageUrl) return;
    autoPointsFor.current = view.imageUrl;
    if (!useUi.getState().profileEditing) set({ profileEditing: true });
  }, [editable, view.imageUrl, perfilPorPontos, set]);

  return (
    <section className="viewer" aria-label={title}>
      <header className="viewer-top">
        <span className="viewer-title">{title}</span>
        {view.status === "pronta" && !perfilPorPontos && (
          <span className="viewer-q ok">Qualidade: boa</span>
        )}
        {perfilPorPontos && <span className="viewer-q warn">Perfil real — análise por pontos</span>}
        {!editable && view.status === "sem-rosto" && <span className="viewer-q bad">Sem rosto</span>}
        {editable && !!img && (
          <button className={`viewer-editbtn ${showEditor ? "on" : ""}`} onClick={toggleProfileEditing}>
            {showEditor ? "Ocultar pontos" : "Marcar pontos"}
          </button>
        )}
      </header>

      <div
        ref={stageRef}
        className="viewer-stage"
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        {!view.imageUrl && <div className="viewer-empty">Sem foto carregada</div>}

        {img && (
          <>
            <MeshCanvas
              image={img}
              landmarks={meshLandmarks}
              stageW={stage.w}
              stageH={stage.h}
              crop={crop}
            />
            {meshLandmarks && (
              <MeasureLabels
                imageW={view.detect!.imageWidth}
                imageH={view.detect!.imageHeight}
                landmarks={view.detect!.landmarks}
                stageW={stage.w}
                stageH={stage.h}
                crop={crop}
              />
            )}
            {showEditor && (
              <ProfileLandmarkEditor
                imageW={img.naturalWidth}
                imageH={img.naturalHeight}
                stageW={stage.w}
                stageH={stage.h}
              />
            )}
            {scanning && <div className="scan-sweep" aria-hidden />}
          </>
        )}

        {view.status === "detectando" && (
          <div className="viewer-overlay">
            <div className="spinner" /> Detectando landmarks…
          </div>
        )}
        {view.status === "sem-rosto" && !showEditor && (
          <div className="viewer-overlay warn">
            {editable
              ? "Foto de perfil real — o mapeamento frontal não se aplica aqui. Use “Marcar pontos”: os pontos cefalométricos são detectados automaticamente e você ajusta o que precisar."
              : "Nenhum rosto detectado. Confira o enquadramento e a iluminação da foto frontal e envie novamente."}
          </div>
        )}
        {view.status === "erro" && <div className="viewer-overlay bad">Erro: {view.erro}</div>}

        {/* na vista de perfil por pontos, o aviso de pose ("reposicione para frontal") não se
            aplica — a foto de perfil está CERTA; o fluxo é pelos pontos cefalométricos. */}
        {aviso && !perfilPorPontos && <div className="viewer-chip warn">{aviso}</div>}

        <div className="viewer-zoom">
          <button onClick={() => setZoom(zoom * 1.2)} aria-label="Aproximar">＋</button>
          <button onClick={() => setZoom(zoom / 1.2)} aria-label="Afastar">－</button>
          <button onClick={resetViewport} aria-label="Ajustar à tela" title="Ajustar à tela">⟳</button>
          <button
            className={focusMode ? "on" : ""}
            onClick={() => setFocusMode(!focusMode)}
            aria-label={focusMode ? "Sair da tela cheia" : "Expandir — tela cheia"}
            title={focusMode ? "Sair da tela cheia (ESC)" : "Expandir — foco no rosto"}
          >
            ⤢
          </button>
          <span className="viewer-zoomval">{Math.round(zoom * 100)}%</span>
        </div>
      </div>
    </section>
  );
}
