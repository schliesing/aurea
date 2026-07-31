// Checklist clínico (Fase 2, item 2.3): trava de segurança antes de emitir o laudo. Ao clicar
// em "Laudo PDF" sem os itens críticos confirmados, este modal abre; ao confirmar tudo, ele mesmo
// emite o laudo (que imprime o checklist). Reusa a linguagem de modal do app (.settings-modal).

import { useSession } from "../store/session";
import { useUi } from "../store/ui";
import { CHECKLIST_ITENS, checklistCompleto, checklistPendencias } from "../lib/checklist";
import { gerarLaudoDaSessao } from "../lib/laudo";

export function ChecklistModal() {
  const open = useUi((s) => s.checklistOpen);
  const setOpen = useUi((s) => s.setChecklistOpen);
  const checklist = useSession((s) => s.checklist);
  const setChecklist = useSession((s) => s.setChecklist);

  if (!open) return null;

  const completo = checklistCompleto(checklist);
  const pendencias = checklistPendencias(checklist);

  const emitir = async () => {
    if (!completo) return;
    setOpen(false);
    await gerarLaudoDaSessao();
  };

  return (
    <div className="modal-backdrop" onClick={() => setOpen(false)}>
      <div
        className="modal settings-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Checklist clínico"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settings-top">
          <h2>Checklist clínico</h2>
          <button className="tool" onClick={() => setOpen(false)}>
            Fechar
          </button>
        </div>
        <p className="modal-lead">
          Confirmação de segurança antes de emitir o laudo. Os itens marcados como{" "}
          <strong>obrigatórios</strong> precisam ser confirmados. Isto não substitui a avaliação
          clínica — é o registro de uma conduta responsável, impresso no laudo.
        </p>

        <div className="settings-body">
          <ul className="checklist">
            {CHECKLIST_ITENS.map((item) => (
              <li key={item.key}>
                <label className="checklist-item">
                  <input
                    type="checkbox"
                    checked={checklist[item.key]}
                    onChange={(e) => setChecklist({ [item.key]: e.target.checked })}
                  />
                  <span className="checklist-label">{item.label}</span>
                  {item.critico && <span className="badge fora">obrigatório</span>}
                </label>
              </li>
            ))}
          </ul>

          <label className="checklist-obs">
            <span className="rail-cap">Observações</span>
            <textarea
              rows={3}
              value={checklist.observacoes ?? ""}
              onChange={(e) => setChecklist({ observacoes: e.target.value })}
              placeholder="Anotações clínicas relevantes (opcional) — impressas no laudo."
            />
          </label>

          {!completo && <p className="region-note">Falta confirmar: {pendencias.join("; ")}.</p>}

          <div className="checklist-actions">
            <button className="btn-primary" disabled={!completo} onClick={emitir}>
              Emitir laudo PDF
            </button>
            <button className="btn-soft" onClick={() => setOpen(false)}>
              Voltar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
