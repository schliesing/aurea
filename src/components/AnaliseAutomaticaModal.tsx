// Modal "Análise automática" — a contraparte AUTOMÁTICA do editor manual. Apresenta o
// relatório região por região: como está / faixa de referência / leitura, mais as hipóteses
// de procedimento de cada região e o plano sugerido (resumo deduplicado).
//
// ⛔ GUARDRAIL: nenhum escore/nota agregado de "beleza" ou "harmonia". Tudo é por métrica e
// por região. O `resumoFaixas` é uma CONTAGEM factual, não uma pontuação. Referência é sempre
// FAIXA por população, nunca "ideal único". Linguagem: "dentro/acima/abaixo da faixa".

import { useSession } from "../store/session";
import { useSettings } from "../store/settings";
import { useUi } from "../store/ui";
import { computeAngulosPerfil } from "../engine/geometry/angulos-perfil";
import {
  montarAnaliseAutomatica,
  type ItemMetrica,
  type SecaoRegiao,
  type StatusFaixa,
} from "../engine/suggest/autoanalise";
import { simularPlanoNoEditor } from "../lib/simular";
import type { Hypothesis } from "../engine/suggest/engine";
import { Disclaimer } from "./Disclaimer";
import { AgeNotice } from "./AgeNotice";

/** Mapeia o status do relatório para a classe de badge/dot já existente (dentro→ideal/verde). */
function statusClass(s: StatusFaixa): "ideal" | "atencao" | "fora" {
  return s === "dentro" ? "ideal" : s;
}
function statusLabel(s: StatusFaixa): string {
  return s === "dentro" ? "Dentro da faixa" : s === "atencao" ? "Atenção" : "Fora da faixa";
}

function ItemRow({ it }: { it: ItemMetrica }) {
  return (
    <div className="auto-item">
      <div className="auto-item-top">
        <span className="metric-label">{it.metrica}</span>
        {it.requerPerfil ? (
          <span className="badge atencao">Requer perfil</span>
        ) : (
          <span className={`badge ${statusClass(it.status)}`}>{statusLabel(it.status)}</span>
        )}
      </div>
      <div className="auto-item-vals">
        <span>
          Como está: <strong>{it.valorTexto ?? "—"}</strong>
        </span>
        <span>
          Faixa de referência: <strong>{it.faixaTexto}</strong>
        </span>
      </div>
      <p className="region-note" style={{ marginTop: 4 }}>
        {it.leitura}
      </p>
    </div>
  );
}

function prioridade(conf: number): string {
  return conf >= 0.7 ? "alta" : conf >= 0.5 ? "média" : "baixa";
}

function SugestaoRow({ h }: { h: Hypothesis }) {
  return (
    <div className="hyp-row-wrap">
      <div className="hyp-row">
        <div className="hyp-info">
          <span className="hyp-name">{h.nome}</span>
          <span className="hyp-agente">{h.agente}</span>
        </div>
        <div className="hyp-conf">
          <div className="hyp-bar">
            <i style={{ width: `${Math.round(h.confianca * 100)}%` }} />
          </div>
          <span>prioridade {prioridade(h.confianca)}</span>
        </div>
      </div>
      {h.contraindicacoes.length > 0 && (
        <p className="contraind-warn">
          ⚠️ <b>Contraindicações:</b> {h.contraindicacoes.join(", ")}
        </p>
      )}
      {h.disclaimer && (
        <p className="region-note" style={{ marginTop: 4 }}>
          {h.disclaimer}
        </p>
      )}
    </div>
  );
}

function RegiaoCard({ sec }: { sec: SecaoRegiao }) {
  const semDados = sec.itens.length === 0 && sec.sugestoes.length === 0;
  return (
    <div className="region-card auto-region">
      <div className="region-head">
        <span>{sec.label}</span>
      </div>
      {semDados ? (
        <p className="region-note" style={{ marginTop: 0 }}>
          Sem métricas disponíveis para esta região com os dados atuais.
        </p>
      ) : (
        <>
          {sec.itens.map((it) => (
            <ItemRow key={`${sec.regiao}-${it.metrica}`} it={it} />
          ))}
          {sec.sugestoes.length > 0 && (
            <div className="auto-sugestoes">
              <span className="rail-cap">Hipóteses para avaliação</span>
              {sec.sugestoes.map((h) => (
                <SugestaoRow key={h.id} h={h} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function AnaliseAutomaticaModal() {
  const open = useUi((s) => s.analiseAutoOpen);
  const setOpen = useUi((s) => s.setAnaliseAutoOpen);
  const frontal = useSession((s) => s.frontal);
  const perfil = useSession((s) => s.perfil);
  const paciente = useSession((s) => s.paciente);
  const profilePoints = useSession((s) => s.profilePoints);
  const enabled = useSettings((s) => s.enabled);

  if (!open) return null;

  // ângulos de perfil só se houver foto de perfil; corrige a proporção (mesma regra do RegionsPanel)
  const aspect = perfil.imageWidth && perfil.imageHeight ? perfil.imageWidth / perfil.imageHeight : 1;
  const angulos = perfil.imageUrl
    ? computeAngulosPerfil(profilePoints, paciente.sexo, paciente.etnia, aspect)
    : null;
  const analise = montarAnaliseAutomatica(frontal.metrics, angulos, enabled);
  const { dentro, atencao, fora, total } = analise.resumoFaixas;

  // PASSO 2 — simulação automática: semeia o plano como warps ajustáveis no editor manual
  // (helper compartilhado com o wizard "Dois modos" — lib/simular.ts).
  const podeSimular = !!frontal.detect && !!frontal.metrics && analise.planoSugerido.length > 0;
  const simularNoEditor = () => {
    if (simularPlanoNoEditor() === "ok") setOpen(false);
  };

  return (
    <div className="modal-backdrop" onClick={() => setOpen(false)}>
      <div
        className="modal settings-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Análise automática"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="settings-top">
          <h2>Análise automática</h2>
          <button className="tool" onClick={() => setOpen(false)}>
            Fechar
          </button>
        </div>
        <p className="modal-lead">
          Comparação de cada medida com <strong>faixas de referência por população</strong>{" "}
          (sexo/etnia), não com um ideal único. Leitura região por região para{" "}
          <strong>avaliação profissional</strong> — não é diagnóstico nem escore de rosto.
        </p>

        <div className="settings-body">
          <AgeNotice />

          {!frontal.metrics && (
            <p className="region-note" style={{ marginTop: 0 }}>
              Carregue a foto frontal para gerar o relatório por terços, quintos e simetria.
              {perfil.imageUrl ? "" : " O perfil (ângulos) entra ao marcar os pontos na foto de perfil."}
            </p>
          )}

          {analise.regioes.map((sec) => (
            <RegiaoCard key={sec.regiao} sec={sec} />
          ))}

          <div className="region-card auto-plano">
            <div className="region-head">
              <span>Plano sugerido (resumo)</span>
            </div>
            <p className="region-note" style={{ marginTop: 0, marginBottom: 8 }}>
              Procedimentos priorizados pelos desvios das métricas (deduplicados). Prioridade de
              avaliação, não probabilidade nem prescrição — confirmar em consulta.
            </p>
            {analise.planoSugerido.length > 0 ? (
              analise.planoSugerido.map((h) => <SugestaoRow key={h.id} h={h} />)
            ) : (
              <p className="region-note" style={{ marginTop: 0 }}>
                Nenhuma hipótese habilitada foi acionada pelos dados atuais.
              </p>
            )}
            {podeSimular && (
              <>
                <button className="login-btn" style={{ marginTop: 12 }} onClick={simularNoEditor}>
                  Simular no editor (ponto de partida)
                </button>
                <p className="region-note" style={{ marginTop: 6 }}>
                  Carrega o plano como pontos <strong>ajustáveis</strong> no editor manual (dentro dos
                  limites de deslocamento, anti-dobra e teto de dose). Revise e refine — é um ponto de
                  partida, <strong>não uma prescrição</strong>.
                </p>
              </>
            )}
          </div>

          <div className="region-card auto-resumo">
            <div className="region-head">
              <span>Resumo das faixas (contagem)</span>
            </div>
            <div className="auto-resumo-counts">
              <span>
                <i className="dot ideal" /> {dentro} dentro da faixa
              </span>
              <span>
                <i className="dot atencao" /> {atencao} em atenção
              </span>
              <span>
                <i className="dot fora" /> {fora} fora da faixa
              </span>
            </div>
            <p className="region-note">
              Contagem factual de {total} métrica{total === 1 ? "" : "s"} avaliada
              {total === 1 ? "" : "s"} — não é uma nota nem um escore do rosto.
            </p>
          </div>

          <Disclaimer />
        </div>
      </div>
    </div>
  );
}
