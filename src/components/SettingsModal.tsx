// Configuração: o profissional liga/desliga cada procedimento do catálogo. Só os
// habilitados aparecem nas sugestões/hipóteses. Persiste no localStorage (via store).

import { PROCEDURE_CATALOG, CONTRAINDICACOES, type Agente, type Categoria } from "../data/procedure-catalog";
import { useSettings } from "../store/settings";
import { useUi } from "../store/ui";

const CATS: Array<{ id: Categoria; nome: string }> = [
  { id: "injetavel", nome: "Injetáveis (ácido hialurônico / toxina)" },
  { id: "nao-cirurgico", nome: "Não cirúrgicos avançados" },
  { id: "cirurgico-encaminhamento", nome: "Cirúrgicos (hipótese / encaminhamento)" },
];

export function SettingsModal() {
  const open = useUi((s) => s.settingsOpen);
  const setOpen = useUi((s) => s.setSettingsOpen);
  const { enabled, toggle, setCategoria } = useSettings();
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={() => setOpen(false)}>
      <div className="modal settings-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="settings-top">
          <h2>Procedimentos disponíveis</h2>
          <button className="tool" onClick={() => setOpen(false)}>Fechar</button>
        </div>
        <p className="modal-lead">
          Ligue apenas os procedimentos que você realiza/indica. Só os habilitados entram nas
          sugestões e hipóteses.
        </p>

        <div className="settings-body">
          {CATS.map((cat) => {
            const procs = PROCEDURE_CATALOG.filter((p) => p.categoria === cat.id);
            const todosOn = procs.every((p) => enabled[p.id]);
            return (
              <div key={cat.id} className="settings-cat">
                <div className="settings-cat-head">
                  <span>{cat.nome}</span>
                  <button className="link-btn" onClick={() => setCategoria(cat.id, !todosOn)}>
                    {todosOn ? "Desligar todos" : "Ligar todos"}
                  </button>
                </div>
                {procs.map((p) => (
                  <label key={p.id} className="settings-row">
                    <input type="checkbox" checked={!!enabled[p.id]} onChange={() => toggle(p.id)} />
                    <span className="settings-name">
                      {p.nome}
                      <small>
                        {" "}
                        · {p.agente}
                        {p.material ? ` · ${p.material.min}–${p.material.max} ${p.material.unidade}` : " · encaminhamento"}
                        {` · evid. ${p.evidencia}`}
                      </small>
                    </span>
                  </label>
                ))}
              </div>
            );
          })}

          <div className="settings-contra">
            <div className="settings-cat-head">
              <span>⚠️ Contraindicações e segurança</span>
            </div>
            <p className="region-note" style={{ marginTop: 0 }}>
              <strong>Triagem de Transtorno Dismórfico Corporal (TDC)</strong> recomendada antes de qualquer
              procedimento estético. Lista de contraindicações não exaustiva — a avaliação presencial é soberana.
            </p>
            {(Object.keys(CONTRAINDICACOES) as Agente[]).map((ag) => (
              <div key={ag} className="contra-block">
                <strong>{ag}</strong>
                <ul>
                  {CONTRAINDICACOES[ag].map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
