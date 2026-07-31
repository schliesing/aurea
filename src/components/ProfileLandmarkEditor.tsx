// Editor manual dos pontos cefalométricos do PERFIL. Como o MediaPipe falha em perfil
// real, o profissional arrasta cada ponto para o local anatômico sobre a foto. Usa o
// MESMO projetor (fit+zoom+pan) → handles alinhados à imagem. pointer-events só nos
// handles (o fundo continua arrastável para pan).

import { useEffect, useRef, useState } from "react";
import type { ProfilePointId } from "../types";
import { makeProjector } from "../lib/viewport-fit";
import { PROFILE_LABELS } from "../data/profile-defaults";
import { useSession } from "../store/session";
import { useUi } from "../store/ui";
import { objectUrlToDataUrl } from "../lib/api";
import { detectProfile } from "../lib/profile3ddfa";

interface ProfileLandmarkEditorProps {
  imageW: number;
  imageH: number;
  stageW: number;
  stageH: number;
}

export function ProfileLandmarkEditor({ imageW, imageH, stageW, stageH }: ProfileLandmarkEditorProps) {
  const points = useSession((s) => s.profilePoints);
  const setProfilePoint = useSession((s) => s.setProfilePoint);
  const setProfilePoints = useSession((s) => s.setProfilePoints);
  const resetProfilePoints = useSession((s) => s.resetProfilePoints);
  const perfilUrl = useSession((s) => s.perfil.imageUrl);
  const { zoom, panX, panY } = useUi();
  const layerRef = useRef<HTMLDivElement>(null);
  const dragId = useRef<ProfilePointId | null>(null);
  const [auto, setAuto] = useState<{ busy: boolean; msg: string | null }>({ busy: false, msg: null });
  const autoRanFor = useRef<string | null>(null);

  // Detecção automática ao ABRIR os pontos (1× por foto): já entrega os pontos no lugar
  // certo em vez de um monte de pontos-padrão empilhados que o profissional teria que
  // arrastar um a um. Se o serviço estiver fora, degrada para o ajuste manual.
  useEffect(() => {
    if (!perfilUrl || autoRanFor.current === perfilUrl) return;
    autoRanFor.current = perfilUrl;
    void detectarAuto();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perfilUrl]);

  const detectarAuto = async () => {
    if (!perfilUrl || auto.busy) return;
    setAuto({ busy: true, msg: "Detectando perfil…" });
    try {
      const base64 = await objectUrlToDataUrl(perfilUrl);
      const r = await detectProfile(base64);
      if (r.available && r.points) {
        setProfilePoints(r.points);
        const n = Object.keys(r.points).length;
        setAuto({ busy: false, msg: `${n} pontos pré-marcados (${r.source ?? "auto"}) — ajuste o que precisar.` });
      } else {
        setAuto({ busy: false, msg: `Detecção automática indisponível — ${r.reason ?? "ajuste manual"}.` });
      }
    } catch (e) {
      setAuto({ busy: false, msg: e instanceof Error ? e.message : "falha na detecção automática" });
    }
  };

  const { project, unproject } = makeProjector({
    stageW,
    stageH,
    imgW: imageW,
    imgH: imageH,
    zoom,
    panX,
    panY,
  });

  const onMove = (e: React.PointerEvent) => {
    if (!dragId.current || !layerRef.current) return;
    const rect = layerRef.current.getBoundingClientRect();
    const { x, y } = unproject(e.clientX - rect.left, e.clientY - rect.top);
    setProfilePoint(dragId.current, x, y);
  };

  return (
    <div
      ref={layerRef}
      className="profile-editor"
      onPointerMove={onMove}
      onPointerUp={() => (dragId.current = null)}
      onPointerCancel={() => (dragId.current = null)}
    >
      <div className="profile-auto" onPointerDown={(e) => e.stopPropagation()}>
        <button className="profile-auto-btn" onClick={detectarAuto} disabled={auto.busy || !perfilUrl}>
          {auto.busy ? "Detectando…" : "✨ Detectar de novo"}
        </button>
        <button
          className="profile-auto-btn"
          onClick={() => {
            resetProfilePoints();
            setAuto((a) => ({ ...a, msg: "Pontos reposicionados no padrão." }));
          }}
          title="Volta todos os pontos para a posição padrão (desfaz arrastes)"
        >
          ↺ Reposicionar
        </button>
        {auto.msg && <span className="profile-auto-msg">{auto.msg}</span>}
      </div>

      {points.map((p) => {
        const s = project(p.x, p.y);
        return (
          <button
            key={p.id}
            className="profile-handle"
            style={{ left: s.x, top: s.y }}
            title={PROFILE_LABELS[p.id]}
            onPointerDown={(e) => {
              e.stopPropagation();
              (e.target as HTMLElement).setPointerCapture(e.pointerId);
              dragId.current = p.id;
            }}
          >
            <span className="ph-dot" />
            <span className="ph-label">{PROFILE_LABELS[p.id]}</span>
          </button>
        );
      })}
    </div>
  );
}
