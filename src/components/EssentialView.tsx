// Modo Essencial (Fase 2 — "profissional mais rápido"): tela PADRÃO pós-análise.
// PRINCÍPIO (Rafa): a IMAGEM do rosto é o herói e ocupa o máximo do palco; os achados
// prioritários são um ACESSÓRIO — um cartão compacto flutuante que pode recolher para a imagem
// ficar 100%. É apresentação sobre o motor já existente (montarAnaliseAutomatica →
// prioritizeFindings) — nunca escore de "beleza". O toggle leva ao modo avançado (bancada técnica).

import { useState } from "react";
import { useSession } from "../store/session";
import { useSettings } from "../store/settings";
import { useUi } from "../store/ui";
import { computeAngulosPerfil } from "../engine/geometry/angulos-perfil";
import { montarAnaliseAutomatica } from "../engine/suggest/autoanalise";
import { prioritizeFindings, type PriorityFinding } from "../lib/priority-findings";
import { assessConsistency } from "../lib/capture-consistency";

/** rótulo humano do nível de consistência entre capturas (Fase 1). */
const NIVEL_CONSISTENCIA: Record<string, string> = {
  consistente: "boa",
  moderada: "moderada",
  instavel: "baixa",
};

/** cartão de achado — compacto (2 linhas): região + status + medida. A orientação detalhada
 *  fica na "Análise completa"; aqui é acessório, não pode competir com a imagem. */
function FindingCard({ finding }: { finding: PriorityFinding }) {
  return (
    <li className="essential-finding">
      <div className="essential-finding-top">
        <span className="essential-finding-regiao">{finding.regiaoLabel}</span>
        <span className={`badge ${finding.status}`}>{finding.status === "fora" ? "fora" : "atenção"}</span>
      </div>
      <p className="essential-finding-metrica">
        {finding.metrica}
        {finding.valorTexto ? (
          <>
            {" · "}
            <strong>{finding.valorTexto}</strong>
          </>
        ) : null}
        {" · faixa "}
        {finding.faixaTexto}
      </p>
    </li>
  );
}

export function EssentialView() {
  const frontal = useSession((s) => s.frontal);
  const perfil = useSession((s) => s.perfil);
  const paciente = useSession((s) => s.paciente);
  const profilePoints = useSession((s) => s.profilePoints);
  const frontalReplicas = useSession((s) => s.frontalReplicas);
  const setModo = useSession((s) => s.setModo);
  const enabled = useSettings((s) => s.enabled);
  const setEssencialMode = useUi((s) => s.setEssencialMode);
  const setAnaliseAutoOpen = useUi((s) => s.setAnaliseAutoOpen);
  const setWizardOpen = useUi((s) => s.setWizardOpen);

  // o cartão de achados é acessório: pode recolher para a imagem ocupar 100% do palco.
  const [painelAberto, setPainelAberto] = useState(true);

  // mesma montagem do RegionsPanel/AnaliseAutomaticaModal — reusa o motor, não recalcula nada.
  const aspect = perfil.imageWidth && perfil.imageHeight ? perfil.imageWidth / perfil.imageHeight : 1;
  const angulos = perfil.imageUrl
    ? computeAngulosPerfil(profilePoints, paciente.sexo, paciente.etnia, aspect)
    : null;
  const analise = montarAnaliseAutomatica(frontal.metrics, angulos, enabled);
  const consistencia = assessConsistency(frontalReplicas);
  const { achados, totalRelevantes, resumo, capturaInstavel } = prioritizeFindings(analise, { consistencia });

  const consistTxt = consistencia.nCapturas >= 2 ? NIVEL_CONSISTENCIA[consistencia.nivelGeral] : null;
  const podeSimular = !!frontal.metrics && analise.planoSugerido.length > 0;
  const nAchados = resumo.fora + resumo.atencao;

  return (
    <div className="essential">
      {/* IMAGEM = HERÓI: a foto do rosto ocupa todo o palco. */}
      <div className="essential-stage">
        {frontal.imageUrl ? (
          <img src={frontal.imageUrl} alt="Foto frontal do paciente" />
        ) : (
          <div className="essential-stage-empty">Sem foto frontal</div>
        )}
      </div>

      <button
        className="essential-adv"
        onClick={() => setEssencialMode(false)}
        title="Abrir a bancada técnica completa (malha, métricas, editor)"
      >
        Modo avançado ⚙
      </button>

      {/* ACESSÓRIO: cartão compacto com os achados prioritários — recolhível. */}
      {painelAberto ? (
        <aside className="essential-panel">
          <div className="essential-panel-head">
            <strong>{paciente.nome || "Paciente"}</strong>
            <button
              className="essential-panel-close"
              onClick={() => setPainelAberto(false)}
              title="Recolher — ver só a imagem"
              aria-label="Recolher painel de achados"
            >
              ✕
            </button>
          </div>

          <div className="essential-resumo">
            <span className="essential-count">
              <i className="dot fora" />
              {resumo.fora} fora
            </span>
            <span className="essential-count">
              <i className="dot atencao" />
              {resumo.atencao} atenção
            </span>
            <span className="essential-count">
              <i className="dot ideal" />
              {resumo.dentro} na faixa
            </span>
            {consistTxt ? (
              <span className={`essential-consist ${consistencia.nivelGeral}`}>Consistência: {consistTxt}</span>
            ) : null}
          </div>

          {capturaInstavel ? (
            <p className="essential-aviso">⚠ Medidas variaram entre as capturas — repita a foto antes de decidir.</p>
          ) : null}

          {achados.length === 0 ? (
            <p className="essential-vazio">Nenhuma medida fora da faixa nesta captura.</p>
          ) : (
            <ol className="essential-findings">
              {achados.map((f) => (
                <FindingCard key={`${f.regiao}-${f.metrica}`} finding={f} />
              ))}
            </ol>
          )}

          {totalRelevantes > achados.length ? (
            <button className="essential-mais" onClick={() => setEssencialMode(false)}>
              +{totalRelevantes - achados.length} no modo avançado
            </button>
          ) : null}

          <div className="essential-actions">
            <button
              className="btn-primary"
              disabled={!podeSimular}
              onClick={() => {
                setModo("harmonizacao");
                setWizardOpen(true);
              }}
              title={podeSimular ? "Simular a harmonização" : "Sem plano sugerido para simular"}
            >
              Simular
            </button>
            <button className="btn-soft" onClick={() => setAnaliseAutoOpen(true)}>
              Análise completa
            </button>
          </div>
        </aside>
      ) : (
        <button
          className="essential-panel-open"
          onClick={() => setPainelAberto(true)}
          title="Mostrar os achados prioritários"
        >
          {nAchados > 0 ? `${nAchados} achado${nAchados > 1 ? "s" : ""} ▸` : "Achados ▸"}
        </button>
      )}
    </div>
  );
}
