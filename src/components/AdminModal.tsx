// Tela de administração (somente papel admin). Duas abas:
//  • Profissionais — criar, editar papel/nome, ativar/desativar, resetar senha, rotacionar sessão.
//  • Segurança — rotação GLOBAL de sessões + integridade da trilha de auditoria (hash-chain).
// Toda ação é auditada no backend. O admin não consegue se trancar para fora (trava do
// último admin ativo no servidor).

import { useEffect, useState } from "react";
import { useUi } from "../store/ui";
import { useAuth } from "../store/auth";
import {
  listProfissionais,
  criarProfissional,
  atualizarProfissional,
  resetarSenha,
  rotacionarProfissional,
  rotacionarTodasSessoes,
  getAuditInfo,
  getSecurityStatus,
  getTelemetria,
  getValidacao,
  type ProfAdmin,
  type Role,
  type AuditInfo,
  type AuditAction,
  type SecurityStatus,
  type TelemetriaResumo,
  type ValidacaoRelatorio,
} from "../lib/api";

type Aba = "profissionais" | "seguranca" | "metricas";

const ROLE_LABEL: Record<Role, string> = { admin: "Administrador", prof: "Profissional", view: "Visualização" };

const AUDIT_ACTIONS: AuditAction[] = [
  "BIOMETRIC_INGESTION",
  "DATA_ACCESS",
  "DELETION",
  "CONSENT_CHANGE",
  "EXPORT",
  "SESSION_SAVE",
  "PURGE",
  "LOGIN",
  "LOGIN_FAIL",
  "PASSWORD_CHANGE",
  "ADMIN_CREATE_PROF",
  "ADMIN_UPDATE_PROF",
  "ADMIN_RESET_PW",
  "ROLE_CHANGE",
  "SESSION_ROTATE",
];

export function AdminModal() {
  const open = useUi((s) => s.adminOpen);
  const setOpen = useUi((s) => s.setAdminOpen);
  const meId = useAuth((s) => s.prof?.id);

  const [aba, setAba] = useState<Aba>("profissionais");
  const [profs, setProfs] = useState<ProfAdmin[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  // form de criação
  const [novo, setNovo] = useState({ nome: "", email: "", role: "prof" as Role, senha: "" });
  const [criando, setCriando] = useState(false);

  const recarregar = () => {
    setErro(null);
    listProfissionais()
      .then(setProfs)
      .catch((e) => setErro(e instanceof Error ? e.message : "falha ao carregar"));
  };

  useEffect(() => {
    if (open) {
      setAba("profissionais");
      setMsg(null);
      recarregar();
    }
  }, [open]);

  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(null), 2600);
  };

  const criar = async () => {
    if (!novo.nome.trim() || !novo.email.trim() || novo.senha.length < 8) {
      setErro("Preencha nome, e-mail e senha (≥8).");
      return;
    }
    setCriando(true);
    setErro(null);
    try {
      await criarProfissional({ nome: novo.nome.trim(), email: novo.email.trim(), role: novo.role, senha: novo.senha });
      setNovo({ nome: "", email: "", role: "prof", senha: "" });
      flash("Profissional criado (senha provisória — troca no 1º acesso).");
      recarregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message.replace(/^API \d+ /, "") : "falha ao criar");
    } finally {
      setCriando(false);
    }
  };

  const mudar = async (id: string, patch: { nome?: string; role?: Role; ativo?: boolean }) => {
    setErro(null);
    try {
      await atualizarProfissional(id, patch);
      flash("Atualizado.");
      recarregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message.replace(/^API \d+ /, "") : "falha ao atualizar");
    }
  };

  const resetar = async (p: ProfAdmin) => {
    const senha = prompt(`Nova senha provisória para ${p.nome} (≥8 caracteres):`);
    if (!senha) return;
    if (senha.length < 8) return setErro("Senha precisa ter ≥8 caracteres.");
    try {
      await resetarSenha(p.id, senha);
      flash(`Senha de ${p.nome} redefinida (provisória).`);
    } catch (e) {
      setErro(e instanceof Error ? e.message.replace(/^API \d+ /, "") : "falha ao resetar");
    }
  };

  const rotacionar = async (p: ProfAdmin) => {
    try {
      await rotacionarProfissional(p.id);
      flash(`Sessões de ${p.nome} encerradas.`);
    } catch (e) {
      setErro(e instanceof Error ? e.message.replace(/^API \d+ /, "") : "falha ao rotacionar");
    }
  };

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={() => setOpen(false)}>
      <div className="modal settings-modal admin-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="settings-top">
          <h2>Administração</h2>
          <button className="tool" onClick={() => setOpen(false)}>Fechar</button>
        </div>

        <div className="admin-tabs">
          <button className={`tool ${aba === "profissionais" ? "on" : ""}`} onClick={() => setAba("profissionais")}>
            👥 Profissionais
          </button>
          <button className={`tool ${aba === "seguranca" ? "on" : ""}`} onClick={() => setAba("seguranca")}>
            🔐 Segurança
          </button>
          <button className={`tool ${aba === "metricas" ? "on" : ""}`} onClick={() => setAba("metricas")}>
            📊 Métricas
          </button>
        </div>

        {erro && <p className="admin-erro">{erro}</p>}
        {msg && <p className="admin-msg">{msg}</p>}

        {aba === "profissionais" ? (
          <div className="admin-body">
            <form
              className="admin-novo"
              onSubmit={(e) => {
                e.preventDefault();
                void criar();
              }}
            >
              <span className="rail-cap">Novo profissional</span>
              <div className="admin-novo-row">
                <input placeholder="Nome" value={novo.nome} onChange={(e) => setNovo({ ...novo, nome: e.target.value })} />
                <input placeholder="E-mail" type="email" value={novo.email} onChange={(e) => setNovo({ ...novo, email: e.target.value })} />
                <select value={novo.role} onChange={(e) => setNovo({ ...novo, role: e.target.value as Role })}>
                  <option value="prof">Profissional</option>
                  <option value="view">Visualização</option>
                  <option value="admin">Administrador</option>
                </select>
                <input placeholder="Senha provisória (≥8)" type="text" value={novo.senha} onChange={(e) => setNovo({ ...novo, senha: e.target.value })} />
                <button className="btn-primary" type="submit" disabled={criando}>
                  {criando ? "Criando…" : "Criar"}
                </button>
              </div>
            </form>

            <div className="admin-list">
              {profs.map((p) => (
                <div key={p.id} className={`admin-prof ${p.ativo ? "" : "off"}`}>
                  <div className="admin-prof-id">
                    <strong>{p.nome}{p.id === meId ? " (você)" : ""}</strong>
                    <small>{p.email}</small>
                    <small className="admin-meta">
                      {p.pacientes} paciente(s) · {p.sessoes} sessão(ões) ·{" "}
                      {p.ultimoLogin ? `último acesso ${new Date(p.ultimoLogin).toLocaleDateString("pt-BR")}` : "nunca acessou"}
                      {p.mustChangePw ? " · senha provisória" : ""}
                    </small>
                  </div>
                  <div className="admin-prof-ctl">
                    <select
                      value={p.role}
                      disabled={p.id === meId}
                      title={p.id === meId ? "Você não pode mudar seu próprio papel" : "Papel de acesso"}
                      onChange={(e) => mudar(p.id, { role: e.target.value as Role })}
                    >
                      {(["admin", "prof", "view"] as Role[]).map((r) => (
                        <option key={r} value={r}>{ROLE_LABEL[r]}</option>
                      ))}
                    </select>
                    <button className="link-btn" onClick={() => resetar(p)}>Resetar senha</button>
                    <button className="link-btn" onClick={() => rotacionar(p)} title="Encerra todas as sessões deste profissional">Encerrar sessões</button>
                    <button
                      className={`link-btn ${p.ativo ? "danger" : ""}`}
                      disabled={p.id === meId}
                      onClick={() => mudar(p.id, { ativo: !p.ativo })}
                    >
                      {p.ativo ? "Desativar" : "Reativar"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : aba === "seguranca" ? (
          <SegurancaTab onAfterGlobal={() => flash("Todas as sessões foram rotacionadas.")} setErro={setErro} />
        ) : (
          <MetricasTab setErro={setErro} />
        )}
      </div>
    </div>
  );
}

const PAGE_SIZE = 40;

function SegurancaTab({ onAfterGlobal, setErro }: { onAfterGlobal: () => void; setErro: (s: string) => void }) {
  const [audit, setAudit] = useState<AuditInfo | null>(null);
  const [sec, setSec] = useState<SecurityStatus | null>(null);
  const [rotando, setRotando] = useState(false);
  const logout = useAuth((s) => s.logout);

  // filtros de busca do audit
  const [fAction, setFAction] = useState<AuditAction | "">("");
  const [fResult, setFResult] = useState<"" | "SUCCESS" | "FAILURE">("");
  const [fDe, setFDe] = useState("");
  const [fAte, setFAte] = useState("");
  const [fPaciente, setFPaciente] = useState("");
  const [pagina, setPagina] = useState(1);
  const [carregandoAudit, setCarregandoAudit] = useState(false);

  const buscarAudit = (p: number = pagina) => {
    setCarregandoAudit(true);
    getAuditInfo({
      action: fAction || undefined,
      result: fResult || undefined,
      de: fDe ? new Date(fDe).toISOString() : undefined,
      ate: fAte ? new Date(fAte).toISOString() : undefined,
      pacienteId: fPaciente.trim() || undefined,
      pagina: p,
      porPagina: PAGE_SIZE,
    })
      .then((r) => {
        setAudit(r);
        setPagina(p);
      })
      .catch(() => setAudit(null))
      .finally(() => setCarregandoAudit(false));
  };

  useEffect(() => {
    buscarAudit(1);
    getSecurityStatus().then(setSec).catch(() => setSec(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const limparFiltros = () => {
    setFAction("");
    setFResult("");
    setFDe("");
    setFAte("");
    setFPaciente("");
    setPagina(1);
    setCarregandoAudit(true);
    getAuditInfo({ pagina: 1, porPagina: PAGE_SIZE })
      .then((r) => {
        setAudit(r);
        setPagina(1);
      })
      .catch(() => setAudit(null))
      .finally(() => setCarregandoAudit(false));
  };

  const totalPaginas = audit ? Math.max(1, Math.ceil(audit.total / audit.porPagina)) : 1;

  const rotacionarTudo = async () => {
    if (!confirm("Encerrar as sessões de TODOS os profissionais? Todo mundo (inclusive você) terá que entrar de novo.")) return;
    setRotando(true);
    try {
      await rotacionarTodasSessoes();
      onAfterGlobal();
      setTimeout(() => logout(), 1200); // a própria sessão do admin também caiu
    } catch (e) {
      setErro(e instanceof Error ? e.message.replace(/^API \d+ /, "") : "falha");
    } finally {
      setRotando(false);
    }
  };

  return (
    <div className="admin-body">
      {sec?.deployEnv === "production" && !sec.credenciaisRotacionadasEm && (
        <div className="admin-card age-card">
          <span className="rail-cap">⚠️ Credenciais ainda não rotacionadas</span>
          <p className="region-note">
            Este servidor está em produção mas nenhuma rotação de credencial foi registrada desde o
            deploy — a senha do admin seed ainda pode ser a padrão, ou o segredo JWT nunca foi
            trocado. Troque sua senha (perfil) ou rode <code>node scripts/rotate-jwt.mjs</code> no
            servidor.
          </p>
        </div>
      )}
      {sec?.credenciaisRotacionadasEm && (
        <p className="region-note small">
          ✓ Última rotação de credencial registrada: {new Date(sec.credenciaisRotacionadasEm).toLocaleString("pt-BR")}
        </p>
      )}

      <div className="admin-card">
        <span className="rail-cap">Rotação de sessões</span>
        <p className="region-note">
          Encerra todos os tokens de acesso de uma vez (rotação por versão). Use ao desligar alguém,
          suspeitar de vazamento de token, ou após rotacionar o segredo do servidor.
        </p>
        <button className="btn-soft danger" onClick={rotacionarTudo} disabled={rotando}>
          {rotando ? "Rotacionando…" : "🔄 Encerrar TODAS as sessões"}
        </button>
        <p className="region-note small">
          Rotação do segredo JWT (credencial global) é feita no servidor: <code>node scripts/rotate-jwt.mjs</code> + restart.
        </p>
      </div>

      <div className="admin-card">
        <span className="rail-cap">Trilha de auditoria</span>

        <form
          className="audit-filtros"
          onSubmit={(e) => {
            e.preventDefault();
            buscarAudit(1);
          }}
        >
          <select value={fAction} onChange={(e) => setFAction(e.target.value as AuditAction | "")}>
            <option value="">Todas as ações</option>
            {AUDIT_ACTIONS.map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
          <select value={fResult} onChange={(e) => setFResult(e.target.value as "" | "SUCCESS" | "FAILURE")}>
            <option value="">Qualquer resultado</option>
            <option value="SUCCESS">Sucesso</option>
            <option value="FAILURE">Falha</option>
          </select>
          <input type="date" value={fDe} onChange={(e) => setFDe(e.target.value)} title="De" />
          <input type="date" value={fAte} onChange={(e) => setFAte(e.target.value)} title="Até" />
          <input
            placeholder="ID do paciente (UUID)"
            value={fPaciente}
            onChange={(e) => setFPaciente(e.target.value)}
          />
          <button className="btn-soft" type="submit" disabled={carregandoAudit}>Buscar</button>
          <button className="link-btn" type="button" onClick={limparFiltros} disabled={carregandoAudit}>Limpar</button>
        </form>

        {!audit ? (
          <p className="region-note">Carregando…</p>
        ) : (
          <>
            <p className={`audit-integ ${audit.integridade.ok ? "ok" : "bad"}`}>
              {audit.integridade.ok ? "✓ Cadeia íntegra" : "⚠ Cadeia QUEBRADA"} · {audit.integridade.total} registros no total · {audit.total} encontrados nesta busca
            </p>
            <div className="audit-list">
              {audit.recentes.length === 0 && <p className="region-note">Nenhum evento encontrado com esses filtros.</p>}
              {audit.recentes.map((r) => (
                <div key={r.id} className={`audit-row ${r.result === "FAILURE" ? "fail" : ""}`}>
                  <span className="audit-seq">#{r.seq}</span>
                  <span className="audit-act">{r.action}</span>
                  <span className="audit-dt">{r.dataType ?? ""}</span>
                  <span className="audit-ts">{new Date(r.timestampUtc).toLocaleString("pt-BR")}</span>
                </div>
              ))}
            </div>
            <div className="audit-paginacao">
              <button className="link-btn" disabled={carregandoAudit || pagina <= 1} onClick={() => buscarAudit(pagina - 1)}>
                ← Anterior
              </button>
              <span className="region-note small">Página {pagina} de {totalPaginas}</span>
              <button className="link-btn" disabled={carregandoAudit || pagina >= totalPaginas} onClick={() => buscarAudit(pagina + 1)}>
                Próxima →
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const TIPO_LABEL: Record<string, string> = {
  sessao_iniciada: "Consultas iniciadas",
  analise_concluida: "Análises concluídas",
  laudo_emitido: "Laudos emitidos",
  apresentacao_aberta: "Modo apresentação",
  simulacao_usada: "Simulações",
  captura_repetida: "Fotos repetidas",
  sessao_abandonada: "Sessões abandonadas",
};

function fmtDuracao(ms: number | null): string {
  if (ms == null) return "—";
  const min = Math.round(ms / 60000);
  return min < 1 ? "< 1 min" : `${min} min`;
}

const MET_LABEL: Record<string, string> = {
  ratioAlar: "Razão alar",
  ratioFifth: "Quintos",
  simetriaPct: "Assimetria",
  razaoTercos: "Terços",
};
const MET_ORDEM = ["razaoTercos", "ratioFifth", "ratioAlar", "simetriaPct"];

// Aba de MÉTRICAS (Fase 4): resumo agregado da telemetria — sem nenhum dado de paciente.
function MetricasTab({ setErro }: { setErro: (s: string) => void }) {
  const [dias, setDias] = useState(30);
  const [res, setRes] = useState<TelemetriaResumo | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [valid, setValid] = useState<ValidacaoRelatorio | null>(null);

  useEffect(() => {
    setCarregando(true);
    getTelemetria(dias)
      .then(setRes)
      .catch(() => setErro("Não foi possível carregar as métricas."))
      .finally(() => setCarregando(false));
  }, [dias, setErro]);

  useEffect(() => {
    getValidacao()
      .then(setValid)
      .catch(() => setValid(null));
  }, []);

  return (
    <div className="admin-body metricas">
      <div className="metricas-head">
        <h3>Métricas de uso — últimos {dias} dias</h3>
        <select value={dias} onChange={(e) => setDias(Number(e.target.value))}>
          <option value={7}>7 dias</option>
          <option value={30}>30 dias</option>
          <option value={90}>90 dias</option>
          <option value={365}>1 ano</option>
        </select>
      </div>
      {carregando && !res ? (
        <p className="region-note">Carregando…</p>
      ) : !res || res.total === 0 ? (
        <p className="region-note">
          Ainda não há dados suficientes. Conforme o Áurea for usado, o tempo de consulta, a repetição de
          foto e a taxa de conclusão aparecem aqui — a base da validação da Fase 4, sem nenhum dado de paciente.
        </p>
      ) : (
        <>
          <div className="metricas-kpis">
            <div className="metrica-kpi">
              <strong>{fmtDuracao(res.tempoMedioConsultaMs)}</strong>
              <span>Tempo médio de consulta</span>
            </div>
            <div className="metrica-kpi">
              <strong>{res.taxaConclusao != null ? `${Math.round(res.taxaConclusao * 100)}%` : "—"}</strong>
              <span>Conclusão (laudo/consulta)</span>
            </div>
            <div className="metrica-kpi">
              <strong>{res.total}</strong>
              <span>Eventos no período</span>
            </div>
          </div>
          <div className="metricas-tipos">
            {Object.entries(res.porTipo)
              .sort((a, b) => b[1] - a[1])
              .map(([tipo, n]) => (
                <div key={tipo} className="metrica-linha">
                  <span>{TIPO_LABEL[tipo] ?? tipo}</span>
                  <span className="metrica-n">{n}</span>
                </div>
              ))}
          </div>
          <p className="region-note small">
            Nenhum dado de paciente é coletado aqui — só contagens agregadas de uso do sistema.
          </p>
        </>
      )}

      {valid && valid.grupos.length > 0 && (
        <div className="validacao-bloco">
          <h3>Validação clínica — distribuição por grupo</h3>
          <p className="region-note small">
            Média de cada métrica por sexo/etnia sobre {valid.totalSessoes} sessões salvas. Grupos com
            poucas sessões (n baixo, destacados) ou médias muito diferentes indicam onde ampliar a coorte
            e checar viés. A validação completa (revisão por especialista, coorte controlada) é processo clínico.
          </p>
          <div className="validacao-tabela">
            <div className="validacao-linha validacao-head">
              <span>Grupo (sexo/etnia)</span>
              <span>n</span>
              {MET_ORDEM.map((k) => (
                <span key={k}>{MET_LABEL[k]}</span>
              ))}
            </div>
            {valid.grupos.map((g) => (
              <div key={g.grupo} className={`validacao-linha ${g.n < 5 ? "poucos" : ""}`}>
                <span>{g.grupo}</span>
                <span>{g.n}</span>
                {MET_ORDEM.map((k) => (
                  <span key={k}>{g.metricas[k] ? g.metricas[k].media.toFixed(2) : "—"}</span>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
