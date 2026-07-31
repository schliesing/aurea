// Trilho esquerdo: fluxo do exame (passos), ferramentas (overlays/editor/tema),
// status da sessão e mini-ficha do paciente. As ferramentas ficam aqui (lateral) para
// liberar o topo e a foto ocupar mais a tela.

import { useSession } from "../store/session";
import { useEditor } from "../store/editor";
import { useAuth } from "../store/auth";
import { checklistCompleto } from "../lib/checklist";
import { Toolbar } from "./Toolbar";
import { SessionActions } from "./SessionActions";
import { openBillingPortal } from "../lib/api";

/** Etapas do exame — trilho de ORIENTAÇÃO ("onde estou / o que falta"). Não força linearidade:
 *  o profissional pula à vontade; o trilho só reflete o progresso real da sessão. */
const STEPS = [
  { key: "captura", label: "Captura" },
  { key: "qualidade", label: "Qualidade" },
  { key: "medidas", label: "Medidas" },
  { key: "plano", label: "Plano" },
  { key: "simulacao", label: "Simulação" },
  { key: "laudo", label: "Laudo" },
] as const;

interface FlowRailProps {
  onNewSession: () => void;
  onCollapse: () => void;
}

export function FlowRail({ onNewSession, onCollapse }: FlowRailProps) {
  const frontal = useSession((s) => s.frontal);
  const paciente = useSession((s) => s.paciente);
  const checklist = useSession((s) => s.checklist);
  const edits = useEditor((s) => s.edits);
  const prof = useAuth((s) => s.prof);
  const logout = useAuth((s) => s.logout);

  async function gerenciarAssinatura() {
    try {
      const { url } = await openBillingPortal();
      window.location.href = url;
    } catch {
      window.alert("Você ainda não tem uma assinatura para gerenciar.");
    }
  }

  // estado de cada etapa a partir do progresso REAL da sessão (monotônico, sem trava).
  const done: Record<(typeof STEPS)[number]["key"], boolean> = {
    captura: !!frontal.imageUrl,
    qualidade: frontal.status === "pronta",
    medidas: !!frontal.metrics,
    plano: !!frontal.metrics, // plano/hipóteses ficam disponíveis assim que há medidas
    simulacao: edits.length > 0,
    laudo: checklistCompleto(checklist),
  };
  const currentIdx = STEPS.findIndex((s) => !done[s.key]); // -1 = tudo concluído

  return (
    <nav className="rail" aria-label="Fluxo do exame">
      <div className="rail-brand">
        <div className="rail-logo" aria-hidden />
        <div>
          <strong>Áurea</strong>
          <span>Análise e harmonização facial</span>
        </div>
        <button className="panel-collapse" onClick={onCollapse} title="Recolher menu" aria-label="Recolher menu">
          ‹
        </button>
      </div>

      <div className="rail-flow-h">
        <span className="rail-cap">Fluxo do exame</span>
        <ol className="flow-trail">
          {STEPS.map((s, i) => {
            const state = done[s.key] ? "done" : i === currentIdx ? "active" : "todo";
            return (
              <li key={s.key} className={`trail-step ${state}`}>
                <span className="trail-node" aria-hidden />
                <span className="trail-label">{s.label}</span>
                {state === "active" && <span className="trail-you">você está aqui</span>}
              </li>
            );
          })}
        </ol>
      </div>

      <div className="rail-tools">
        <span className="rail-cap">Ferramentas</span>
        <Toolbar />
      </div>

      <div className="rail-session-wrap">
        <SessionActions />
      </div>

      <div className="rail-status">
        <span className="rail-cap">Status da sessão</span>
        <div className="rail-stat">
          <span>Qualidade das fotos</span>
          <strong className={frontal.status === "pronta" ? "ok" : ""}>
            {frontal.status === "pronta" ? "boa" : "—"}
          </strong>
        </div>
        <div className="rail-stat">
          <span>Confiabilidade</span>
          <strong className={frontal.detect?.pose.confiavel ? "ok" : "warn"}>
            {frontal.detect ? (frontal.detect.pose.confiavel ? "alta" : "checar pose") : "—"}
          </strong>
        </div>
      </div>

      <div className="rail-patient">
        <span className="rail-cap">Paciente</span>
        <strong>{paciente.nome || "Sem identificação"}</strong>
        <button className="btn-soft" onClick={onNewSession}>Nova sessão</button>
      </div>

      <div className="rail-account">
        <span className="rail-cap">Profissional</span>
        <div className="rail-account-row">
          <strong title={prof?.role}>{prof?.nome ?? "—"}</strong>
          <button className="btn-link" onClick={logout} title="Encerrar sessão">Sair</button>
        </div>
        <button className="btn-link" onClick={gerenciarAssinatura} title="Gerenciar ou cancelar assinatura" style={{ marginTop: 6, textAlign: "left", padding: 0 }}>Gerenciar assinatura</button>
      </div>
    </nav>
  );
}
