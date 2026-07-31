// Fichas de pacientes + histórico entre consultas: busca paciente → lista sessões →
// reabre uma sessão (recarrega foto + landmarks + medidas) ou exclui (revogação no backend).

import { useEffect, useMemo, useState } from "react";
import { useUi } from "../store/ui";
import { useSession } from "../store/session";
import { useAuth } from "../store/auth";
import {
  listPacientes,
  listSessoes,
  getSession,
  deleteSession,
  deletePaciente,
  getToxina90d,
  getConsent,
  revogarConsent,
  exportarPaciente,
  type PacienteRow,
  type SessaoRow,
  type ConsentComprovante,
} from "../lib/api";

/** rótulos legíveis das finalidades do consentimento (LGPD). */
const FINALIDADE_LABEL: Record<string, string> = {
  biometrico: "biometria",
  naoDiagnostico: "apoio (não diagnóstico)",
  armazenamentoFoto: "armazenar foto",
  comparacaoLongitudinal: "comparação longitudinal",
  laudo: "laudo",
  melhoriaModelo: "melhoria do modelo",
};

function finalidadesTexto(f: Record<string, boolean>): string {
  const on = Object.entries(f)
    .filter(([, v]) => v)
    .map(([k]) => FINALIDADE_LABEL[k] ?? k);
  return on.length ? on.join(", ") : "nenhuma";
}

export function HistoryModal() {
  const open = useUi((s) => s.historyOpen);
  const setOpen = useUi((s) => s.setHistoryOpen);
  const loadSavedSession = useSession((s) => s.loadSavedSession);
  const setPriorBtxU = useSession((s) => s.setPriorBtxU);
  const isAdmin = useAuth((s) => s.prof?.role === "admin");

  const [pacientes, setPacientes] = useState<PacienteRow[]>([]);
  const [sel, setSel] = useState<PacienteRow | null>(null);
  const [sessoes, setSessoes] = useState<SessaoRow[]>([]);
  const [consent, setConsent] = useState<ConsentComprovante | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [busca, setBusca] = useState("");

  useEffect(() => {
    if (!open) return;
    setErro(null);
    setSel(null);
    setSessoes([]);
    setConsent(null);
    setBusca("");
    listPacientes()
      .then(setPacientes)
      .catch(() => setErro("Não foi possível carregar as fichas (backend offline?)."));
  }, [open]);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return q ? pacientes.filter((p) => p.nome.toLowerCase().includes(q)) : pacientes;
  }, [pacientes, busca]);

  const abrirPaciente = async (p: PacienteRow) => {
    setSel(p);
    setSessoes(await listSessoes(p.id).catch(() => []));
    setConsent(await getConsent(p.id).catch(() => null));
  };

  // Portabilidade LGPD: baixa TODOS os dados do paciente num JSON estruturado.
  const exportarDados = async (p: PacienteRow) => {
    try {
      const dados = await exportarPaciente(p.id);
      const blob = new Blob([JSON.stringify(dados, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `dados-${p.nome.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "paciente"}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setErro(`Não foi possível exportar os dados de ${p.nome} — tente de novo.`);
    }
  };

  // Revogação (LGPD art. 8 §5): o titular deixa de autorizar o tratamento. NÃO apaga dados —
  // para apagar, use "Excluir ficha". Recarrega o comprovante depois.
  const revogar = async (p: PacienteRow) => {
    if (!confirm(`Revogar o consentimento vigente de ${p.nome}? O titular deixa de autorizar o tratamento. Os dados NÃO são apagados por isto — use "Excluir ficha" para apagar.`))
      return;
    try {
      await revogarConsent(p.id);
      setConsent(await getConsent(p.id).catch(() => null));
    } catch {
      setErro(`Não foi possível revogar o consentimento de ${p.nome} — tente de novo.`);
    }
  };

  // LGPD: apaga a ficha inteira (todas as sessões + fotos). Só admin; confirmação dupla.
  const excluirFicha = async (p: PacienteRow) => {
    if (!confirm(`Excluir DEFINITIVAMENTE a ficha de ${p.nome} e TODAS as suas sessões e fotos? Esta ação é irreversível.`)) return;
    try {
      await deletePaciente(p.id);
    } catch {
      setErro(`Não foi possível excluir a ficha de ${p.nome} — tente de novo (a ficha NÃO foi removida).`);
      return; // não fecha o painel nem recarrega a lista como se tivesse dado certo
    }
    setErro(null);
    setSel(null);
    setSessoes([]);
    setPacientes(await listPacientes().catch(() => []));
  };

  const reabrir = async (s: SessaoRow) => {
    setCarregando(true);
    try {
      const data = await getSession(s.id);
      loadSavedSession(data);
      // busca de novo — imperativo, não uma sessão nova (pode ser a mesma ficha reaberta
      // de novo, com o id igual ao de antes; um efeito reativo nele não dispararia de novo).
      if (data.paciente.id) {
        getToxina90d(data.paciente.id)
          .then((r) => setPriorBtxU(r.btxU))
          .catch(() => setPriorBtxU(0));
      } else {
        setPriorBtxU(0);
      }
      setOpen(false);
    } finally {
      setCarregando(false);
    }
  };

  const excluir = async (s: SessaoRow) => {
    await deleteSession(s.id).catch(() => undefined);
    if (sel) await abrirPaciente(sel);
  };

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={() => setOpen(false)}>
      <div className="modal settings-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="settings-top">
          <h2>Fichas de pacientes</h2>
          <button className="tool" onClick={() => setOpen(false)}>Fechar</button>
        </div>
        {erro && <p className="region-note">{erro}</p>}

        <div className="history-cols">
          <div className="history-col">
            <span className="rail-cap">Pacientes ({pacientes.length})</span>
            <input
              className="ficha-busca"
              placeholder="Buscar paciente…"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
            {pacientes.length === 0 && !erro && <p className="region-note">Nenhuma ficha salva ainda.</p>}
            {filtrados.length === 0 && pacientes.length > 0 && <p className="region-note">Nenhum paciente encontrado.</p>}
            {filtrados.map((p) => (
              <button
                key={p.id}
                className={`history-item ${sel?.id === p.id ? "on" : ""}`}
                onClick={() => abrirPaciente(p)}
              >
                <strong>{p.nome} <span className="ficha-numero">#{p.numero}</span></strong>
                <small>
                  {p.sessoes} sessão(ões) · {p.sexo === "f" ? "fem." : p.sexo === "m" ? "masc." : "—"}
                  {" · "}{new Date(p.criadoEm).toLocaleDateString("pt-BR")}
                </small>
              </button>
            ))}
          </div>

          <div className="history-col">
            <div className="history-col-head">
              <span className="rail-cap">Sessões {sel ? `de ${sel.nome}` : ""}</span>
              {sel && isAdmin && (
                <button className="link-btn danger" onClick={() => excluirFicha(sel)} title="LGPD — apaga a ficha e todos os dados">
                  🗑 Excluir ficha
                </button>
              )}
            </div>

            {sel && (
              <div className="region-card privacy-card">
                <div className="region-head">
                  <span>Privacidade · LGPD</span>
                  {consent?.consentido ? (
                    <span className="badge ideal">consentido</span>
                  ) : (
                    <span className="badge atencao">sem consentimento</span>
                  )}
                </div>
                {consent?.consentido && consent.consent ? (
                  <p className="region-note">
                    Termo {consent.consent.version} · {new Date(consent.consent.criadoEm).toLocaleDateString("pt-BR")}
                    {" · finalidades: "}
                    {finalidadesTexto(consent.consent.finalidades)}
                  </p>
                ) : (
                  <p className="region-note">Nenhum consentimento vigente registrado para este paciente.</p>
                )}
                <div className="history-actions">
                  <button
                    className="link-btn"
                    onClick={() => exportarDados(sel)}
                    title="Portabilidade LGPD — baixa todos os dados do paciente em JSON"
                  >
                    ⬇ Exportar dados
                  </button>
                  {consent?.consentido && (
                    <button
                      className="link-btn danger"
                      onClick={() => revogar(sel)}
                      title="LGPD art. 8º §5º — o titular deixa de autorizar (não apaga dados)"
                    >
                      Revogar consentimento
                    </button>
                  )}
                </div>
              </div>
            )}

            {sel && sessoes.filter((s) => s.metrics).length >= 2 && (
              <div className="region-card evo-card">
                <div className="region-head">
                  <span>Evolução ({sessoes.filter((s) => s.metrics).length} consultas)</span>
                </div>
                <table className="evo-table">
                  <thead>
                    <tr>
                      <th>Data</th>
                      <th>Terço m/inf</th>
                      <th>Quintos</th>
                      <th>Simetria</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessoes
                      .filter((s) => s.metrics)
                      .slice(0, 6)
                      .map((s) => (
                        <tr key={s.id}>
                          <td>{new Date(s.criadoEm).toLocaleDateString("pt-BR")}</td>
                          <td>{s.metrics?.tercos?.ratio2?.toFixed(2) ?? "—"}</td>
                          <td>{s.metrics?.quintos?.ratioFifth?.toFixed(2) ?? "—"}</td>
                          <td>{s.metrics?.simetria?.globalPct != null ? `${s.metrics.simetria.globalPct.toFixed(1)}%` : "—"}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
                <p className="region-note">Compare a tendência entre consultas (mesma pose recomendada), não valores isolados.</p>
              </div>
            )}

            {sel && sessoes.length === 0 && <p className="region-note">Sem sessões.</p>}
            {sessoes.map((s) => (
              <div key={s.id} className="history-sessao">
                <div>
                  <strong>{new Date(s.criadoEm).toLocaleString("pt-BR")}</strong>
                  <small>
                    {s.metrics
                      ? `terços ${s.metrics.tercos?.ratio1?.toFixed(2) ?? "—"} · quintos ${s.metrics.quintos?.ratioFifth?.toFixed(2) ?? "—"}`
                      : "—"}
                  </small>
                </div>
                <div className="history-actions">
                  <button className="link-btn" disabled={carregando} onClick={() => reabrir(s)}>Reabrir</button>
                  <button className="link-btn danger" onClick={() => excluir(s)}>Excluir</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
