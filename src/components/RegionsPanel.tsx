// Painel direito "REGIÕES" — mostra as métricas geométricas da F1 (escala, terços,
// quintos) com badge de status (ideal/atenção/fora). Espelha o painel do print clínico.
// Métricas só aparecem para a vista frontal pronta; perfil/ângulos entram na F2.

import type { ReactNode } from "react";
import type { AnguloResult, FacialMetrics, Fonte, MetricStatus } from "../types";
import { useSession } from "../store/session";
import { useSettings } from "../store/settings";
import { computeAngulosPerfil } from "../engine/geometry/angulos-perfil";
import { hypothesesFromMetrics } from "../engine/suggest/engine";
import { useCountUp } from "../lib/useCountUp";
import { AgeNotice } from "./AgeNotice";

function Badge({ status }: { status: MetricStatus }) {
  const label = status === "ideal" ? "Na faixa" : status === "atencao" ? "Atenção" : "Fora da faixa";
  return <span className={`badge ${status}`}>{label}</span>;
}

/** Valor numérico que "conta" de 0 ao alvo ao aparecer (sensação de medição ao vivo). */
function Count({ value, format }: { value: number; format: (n: number) => string }) {
  const v = useCountUp(value);
  return <>{format(v)}</>;
}

function Row({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="metric-row">
      <span className="metric-label">{label}</span>
      <span className="metric-value">{value}</span>
    </div>
  );
}

function fmtRatio(r: number): string {
  if (!isFinite(r)) return "—";
  const pct = Math.round((r - 1) * 100);
  return `${r.toFixed(2)} (${pct >= 0 ? "+" : ""}${pct}%)`;
}

/** Nota explicativa COLAPSÁVEL (fechada por padrão) — 2026-07-06 (feedback do Rafa: "muita
 *  informação; resumir com dropdown"). O número + badge ficam sempre visíveis; o texto longo
 *  fica a 1 clique, reduzindo o ruído do painel direito. */
function RegionNote({ children }: { children: ReactNode }) {
  return (
    <details className="region-note-toggle">
      <summary>o que é isto?</summary>
      <p className="region-note">{children}</p>
    </details>
  );
}

function MetricsBody({ m }: { m: FacialMetrics }) {
  return (
    <>
      {/* dado interno de engine — colapsado (2026-07-06, auditoria: ninguém age sobre
          "mm por pixel"; o valor completo vai no laudo) */}
      <details className="region-note-toggle scale-details">
        <summary>
          Escala estimada — {m.scale.mmPerPx ? `${m.scale.mmPerPx.toFixed(4)} mm/px` : "—"}
          {m.scale.confiancaMm != null ? ` · confiança ${(m.scale.confiancaMm * 100).toFixed(0)}%` : ""}
        </summary>
        <p className="region-note">
          Referência: {m.scale.refMm.toFixed(1)} mm (intercantal interna). Toda medida em mm
          deriva desta estimativa (variação individual típica: ±5–7%). {m.scale.avisoMm ?? ""}
        </p>
      </details>

      <div className="region-card">
        <div className="region-head">
          <span>Terços faciais</span>
          <Badge status={m.tercos.status} />
        </div>
        <Row
          label={
            <span title="O terço superior usa o TOPO DA MALHA como âncora (não a linha do cabelo) — valor ESTIMADO; ajuste o tricótion no editor de perfil antes de valorizar este número.">
              Superior / médio <em className="metric-est">estimado*</em>
            </span>
          }
          value={<Count value={m.tercos.ratio1} format={fmtRatio} />}
        />
        <Row label="Médio / inferior" value={<Count value={m.tercos.ratio2} format={fmtRatio} />} />
        <RegionNote>
          {m.tercos.nota} *O índice superior/médio é estimado: a âncora superior é o topo da
          malha de detecção, não a linha do cabelo real — confirme antes de usar clinicamente.
        </RegionNote>
      </div>

      <div className="region-card">
        <div className="region-head">
          <span title={fonteTitle(m.quintos.fonte)}>Quintos faciais</span>
          <Badge status={m.quintos.status} />
        </div>
        <Row label="Largura facial / 5 olhos" value={<Count value={m.quintos.ratioFifth} format={fmtRatio} />} />
        <Row label="Base alar / intercantal" value={<Count value={m.quintos.ratioAlar} format={fmtRatio} />} />
        <RegionNote>{m.quintos.nota}</RegionNote>
      </div>

      <div className="region-card">
        <div className="region-head">
          <span>Simetria</span>
          <Badge status={m.simetria.status} />
        </div>
        <Row label="Assimetria média" value={<Count value={m.simetria.globalPct} format={(n) => `${n.toFixed(1)}%`} />} />
        <Row label="Desvio do mento" value={<Count value={m.simetria.desvioMentoMm} format={(n) => `${n.toFixed(1)} mm`} />} />
        <RegionNote>{m.simetria.nota}</RegionNote>
      </div>
    </>
  );
}

/** Formata o valor de um ângulo (°, 0 casas) ou de uma razão como Goode (sem °, 2 casas). */
function fmtAngulo(unidade: "°" | ""): (n: number) => string {
  return unidade === "" ? (n) => n.toFixed(2) : (n) => `${n.toFixed(0)}°`;
}

/** Tooltip de procedência da faixa (autor/ano/população + ressalva honesta). */
function fonteTitle(f?: Fonte): string | undefined {
  if (!f) return undefined;
  const pop = f.populacao ? ` · ${f.populacao}` : "";
  const nota = f.nota ? ` — ${f.nota}` : "";
  return `Referência: ${f.autor} (${f.ano})${pop}${nota}`;
}

/** Desvio à faixa (direção + magnitude), por métrica. Nunca agregado num escore. */
function deltaTexto(a: AnguloResult): string | null {
  if (!a.delta || a.delta.dir === "dentro" || a.faltam) return null;
  const sinal = a.delta.dir === "acima" ? "+" : "−";
  const v = a.unidade === "" ? a.delta.mag.toFixed(2) : `${a.delta.mag.toFixed(0)}°`;
  return `${sinal}${v}`;
}

function ProfileAngles() {
  const points = useSession((s) => s.profilePoints);
  const paciente = useSession((s) => s.paciente);
  const perfil = useSession((s) => s.perfil);
  if (!perfil.imageUrl) return null;

  // desnormaliza pela proporção da foto de perfil (corrige ângulos e a razão de Goode)
  const aspect = perfil.imageWidth && perfil.imageHeight ? perfil.imageWidth / perfil.imageHeight : 1;
  const res = computeAngulosPerfil(points, paciente.sexo, paciente.etnia, aspect);
  const temCervico = res.angulos.some((a) => a.id === "cervicomental" && !a.faltam);

  return (
    <div className="region-card">
      <div className="region-head">
        <span>Perfil — ângulos cefalométricos</span>
      </div>
      <p className="region-note" style={{ marginTop: 0, marginBottom: 8 }}>
        Posicione os pontos sobre a foto de perfil; os ângulos atualizam ao vivo.
      </p>
      {res.angulos.map((a) => {
        const delta = deltaTexto(a);
        return (
          <div key={a.id} className="angle-row" title={fonteTitle(a.fonte)}>
            <span className="metric-label">{a.nome}</span>
            <span className="angle-val">
              {a.faltam ? "—" : <Count value={a.valor} format={fmtAngulo(a.unidade)} />}
              {delta && <span className="angle-delta">{delta}</span>}
              <small>
                {" "}
                ({a.idealMin}–{a.idealMax}
                {a.unidade})
              </small>
            </span>
            <i className={`dot ${a.status === "ideal" ? "ideal" : a.status === "fora" ? "fora" : "atencao"}`} />
          </div>
        );
      })}
      {temCervico && (
        <p className="region-note" style={{ marginTop: 6 }}>
          O ângulo <strong>cervicomental</strong> é muito sensível à postura — flexão do pescoço fecha o
          ângulo artificialmente. Padronize a foto em horizontal de Frankfort. Medida orientativa.
        </p>
      )}
      {res.eline.disponivel && (
        <p className="region-note" style={{ marginTop: 6 }}>
          <strong>Linha E (lábios):</strong> {res.eline.nota}
        </p>
      )}
    </div>
  );
}

function HypothesesSection() {
  const frontal = useSession((s) => s.frontal);
  const points = useSession((s) => s.profilePoints);
  const paciente = useSession((s) => s.paciente);
  const perfil = useSession((s) => s.perfil);
  const enabled = useSettings((s) => s.enabled);

  if (!frontal.metrics) return null;
  const aspect = perfil.imageWidth && perfil.imageHeight ? perfil.imageWidth / perfil.imageHeight : 1;
  const angulos = perfil.imageUrl ? computeAngulosPerfil(points, paciente.sexo, paciente.etnia, aspect) : null;
  const hips = hypothesesFromMetrics(frontal.metrics, angulos, enabled);
  if (hips.length === 0) return null;

  return (
    <div className="region-card hyp-card">
      <div className="region-head">
        <span>Hipóteses para avaliação</span>
      </div>
      <p className="region-note" style={{ marginTop: 0, marginBottom: 8 }}>
        Prioridade de avaliação derivada dos desvios (não é probabilidade nem diagnóstico).
        Confirmar em avaliação clínica.
      </p>
      {hips.slice(0, 6).map((h) => {
        const prio = h.confianca >= 0.7 ? "alta" : h.confianca >= 0.5 ? "média" : "baixa";
        return (
          <div key={h.id} className="hyp-row-wrap">
            <div className="hyp-row">
              <div className="hyp-info">
                <span className="hyp-name">{h.nome}</span>
                <span className="hyp-agente">{h.agente}</span>
              </div>
              <div className="hyp-conf">
                <div className="hyp-bar">
                  <i style={{ width: `${Math.round(h.confianca * 100)}%` }} />
                </div>
                <span>{prio}</span>
              </div>
            </div>
            {h.contraindicacoes.length > 0 && (
              <details className="contraind-details">
                <summary>⚠ Contraindicações ({h.contraindicacoes.length})</summary>
                <p>{h.contraindicacoes.join(", ")}</p>
              </details>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function RegionsPanel({ onCollapse }: { onCollapse: () => void }) {
  const frontal = useSession((s) => s.frontal);

  return (
    <aside className="regions">
      <div className="regions-head">
        <button className="panel-collapse" onClick={onCollapse} title="Recolher regiões" aria-label="Recolher regiões">
          ›
        </button>
        <h2>Regiões</h2>
        <p className="regions-sub">Mapeamento geométrico — vista frontal</p>
      </div>

      <div className="regions-body">
        <AgeNotice />
        {frontal.metrics ? (
          <MetricsBody m={frontal.metrics} />
        ) : (
          <p className="regions-empty">
            Carregue a foto frontal para ver o mapeamento por terços e quintos.
          </p>
        )}
        <HypothesesSection />
        <ProfileAngles />
      </div>

    </aside>
  );
}
