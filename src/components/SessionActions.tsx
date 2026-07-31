// Ações da sessão: salvar no backend (com fotos cifradas), exportar laudo PDF e abrir
// o histórico. Fica no rail. O salvar é opcional — o app funciona sem backend.

import { useState } from "react";
import { useSession } from "../store/session";
import { useSettings } from "../store/settings";
import { useEditor } from "../store/editor";
import { useUi } from "../store/ui";
import { useAuth } from "../store/auth";
import { computeAngulosPerfil } from "../engine/geometry/angulos-perfil";
import { hypothesesFromMetrics } from "../engine/suggest/engine";
import { dosePlanFromEdits } from "../engine/warp/plan";
import { saveSession, getToxina90d, objectUrlToDataUrl } from "../lib/api";
import { CONSENT_VERSION, gerarLaudoDaSessao } from "../lib/laudo";
import { checklistCompleto } from "../lib/checklist";

type Estado = "idle" | "saving" | "saved" | "error";

export function SessionActions() {
  const session = useSession();
  const enabled = useSettings((s) => s.enabled);
  const edits = useEditor((s) => s.edits);
  const setHistoryOpen = useUi((s) => s.setHistoryOpen);
  const setAdminOpen = useUi((s) => s.setAdminOpen);
  const setPerfilOpen = useUi((s) => s.setPerfilOpen);
  const setChecklistOpen = useUi((s) => s.setChecklistOpen);
  const isAdmin = useAuth((s) => s.prof?.role === "admin");
  const [estado, setEstado] = useState<Estado>("idle");

  const { frontal, perfil, paciente, profilePoints, modelVersion, setPriorBtxU, setPaciente, consentId } = session;
  const pronto = frontal.status === "pronta" && frontal.detect;

  const hipoteses = () => {
    const ang = perfil.imageUrl ? computeAngulosPerfil(profilePoints, paciente.sexo, paciente.etnia) : null;
    return hypothesesFromMetrics(frontal.metrics, ang, enabled);
  };

  const salvar = async () => {
    if (!pronto || !frontal.detect) return;
    setEstado("saving");
    try {
      const fotos = [];
      if (frontal.imageUrl) {
        fotos.push({
          vista: "frontal",
          dataUrl: await objectUrlToDataUrl(frontal.imageUrl),
          larguraPx: frontal.detect.imageWidth,
          alturaPx: frontal.detect.imageHeight,
        });
      }
      if (perfil.imageUrl) {
        fotos.push({ vista: "perfil-direito", dataUrl: await objectUrlToDataUrl(perfil.imageUrl) });
      }
      const dose = dosePlanFromEdits(edits, frontal.detect.landmarks, enabled);
      const resp = await saveSession({
        paciente: {
          id: paciente.pacienteId,
          nome: paciente.nome,
          sexo: paciente.sexo,
          etnia: paciente.etnia,
          dataNascimento: paciente.dataNascimento,
        },
        consentVersion: CONSENT_VERSION,
        consentId,
        escalaMm: frontal.metrics?.scale.mmPerPx,
        modelVersion,
        metrics: frontal.metrics,
        landmarks: {
          frontal: {
            points: frontal.detect.landmarks,
            w: frontal.detect.imageWidth,
            h: frontal.detect.imageHeight,
          },
        },
        edicoes: edits,
        sugestoes: hipoteses(),
        doseBtxU: dose.totals.btxU,
        doseAhMl: dose.totals.ahMl,
        fotos,
      });
      setPaciente({ pacienteId: resp.pacienteId }); // reusa o mesmo paciente nos próximos saves
      // busca de novo (imperativo, não depende de pacienteId TER MUDADO — o id se repete
      // entre saves do mesmo paciente, então um efeito reativo nele não dispararia de novo)
      getToxina90d(resp.pacienteId)
        .then((r) => setPriorBtxU(r.btxU - dose.totals.btxU))
        .catch(() => undefined);
      setEstado("saved");
      setTimeout(() => setEstado("idle"), 2500);
    } catch {
      setEstado("error");
      setTimeout(() => setEstado("idle"), 3500);
    }
  };

  const laudo = async () => {
    // gate de segurança (Fase 2, item 2.3): sem os itens CRÍTICOS do checklist clínico
    // confirmados, abre o modal em vez de emitir. Ao confirmar lá, o próprio modal emite.
    if (!checklistCompleto(session.checklist)) {
      setChecklistOpen(true);
      return;
    }
    await gerarLaudoDaSessao();
  };

  return (
    <div className="rail-session">
      <span className="rail-cap">Sessão</span>
      <button className="btn-soft" onClick={salvar} disabled={!pronto || estado === "saving"}>
        {estado === "saving" ? "Salvando…" : estado === "saved" ? "✓ Salva" : estado === "error" ? "Erro" : "💾 Salvar"}
      </button>
      <button className="btn-soft" onClick={laudo} disabled={!pronto}>
        📄 Laudo PDF
      </button>
      <button className="btn-soft" onClick={() => setHistoryOpen(true)}>
        🗂 Fichas
      </button>
      <button className="btn-soft" onClick={() => setPerfilOpen(true)}>
        🏥 Minha clínica
      </button>
      {isAdmin && (
        <button className="btn-soft" onClick={() => setAdminOpen(true)}>
          ⚙️ Administração
        </button>
      )}
    </div>
  );
}
