// Wizard de dois modos (Harmonização × Realce). Componente NOVO e opt-in: abre por um botão,
// grava `modo`/`realceIntensidade` no store, e é totalmente ignorável (sem abrir, o sistema se
// comporta como antes). Segue o padrão visual dos outros modais (modal-backdrop / modal).
//
// ⛔ GUARDRAIL preservado: nenhuma tela exibe escore único de beleza. O resumo é por métrica/região.

import { useEffect, useMemo, useState } from "react";
import { useUi } from "../store/ui";
import { useSession } from "../store/session";
import { useEditor } from "../store/editor";
import { classifyFaceShape } from "../engine/geometry/face-shape";
import { medidasHarmonicas } from "../engine/geometry/harmonic-measure";
import { planoHarmonizacao } from "../engine/suggest/alignment";
import { planoRealce } from "../engine/suggest/enhancement";
import { morphEditsFromPlano } from "../engine/warp/mode-morph";
import { MORPH_CONTROL_ID } from "../data/morph-control-points";
import { perfilHarmonico } from "../data/harmonic-norms";
import type { ModoOperacao } from "../engine/suggest/alignment";
import type { MetricaHarmonica } from "../data/harmonic-norms";

// Conduta em linguagem clara por métrica + direção. NÃO é prescrição — é a leitura do que
// a prévia representa. A dose real segue os tetos de segurança do sistema.
const CONDUTA: Record<MetricaHarmonica, { aumentar: string; reduzir: string }> = {
  intercantalRatio: { aumentar: "afastar levemente os olhos", reduzir: "aproximar levemente os olhos" },
  olhoLarguraRatio: { aumentar: "realçar a abertura ocular", reduzir: "suavizar a abertura ocular" },
  narizLarguraRatio: { aumentar: "alargar a base do nariz", reduzir: "afinar a base alar do nariz" },
  bocaLarguraRatio: { aumentar: "realçar a largura da boca", reduzir: "reduzir a largura da boca" },
  bocaAlturaRatio: { aumentar: "dar volume ao vermelhão dos lábios", reduzir: "reduzir o volume labial" },
  mentoProjRatio: { aumentar: "projetar o mento (preenchimento/mento)", reduzir: "recuar a projeção do mento" },
  mandibulaAfil: { aumentar: "definir o contorno mandibular", reduzir: "suavizar o ângulo mandibular" },
};

const NOME_METRICA: Record<MetricaHarmonica, string> = {
  intercantalRatio: "Distância intercantal",
  olhoLarguraRatio: "Tamanho dos olhos",
  narizLarguraRatio: "Largura do nariz",
  bocaLarguraRatio: "Largura da boca",
  bocaAlturaRatio: "Altura da boca",
  mentoProjRatio: "Projeção do mento",
  mandibulaAfil: "Contorno mandibular",
};
const NOME_FORMATO: Record<string, string> = {
  oval: "Oval", redondo: "Redondo", quadrado: "Quadrado", triangular: "Triangular (coração)", oblongo: "Oblongo",
};

type Passo = "arte" | "escolha" | "ajuste" | "resumo";

export function ModeWizard() {
  const open = useUi((s) => s.wizardOpen);
  const setOpen = useUi((s) => s.setWizardOpen);
  const frontal = useSession((s) => s.frontal);
  const paciente = useSession((s) => s.paciente);
  const modo = useSession((s) => s.modo);
  const setModo = useSession((s) => s.setModo);
  const realceIntensidade = useSession((s) => s.realceIntensidade);
  const setRealceIntensidade = useSession((s) => s.setRealceIntensidade);
  const mirrorSuavizacao = useSession((s) => s.mirrorSuavizacao);
  const setMirrorSuavizacao = useSession((s) => s.setMirrorSuavizacao);
  const loadEdits = useEditor((s) => s.loadEdits);
  const setEditorActive = useEditor((s) => s.setActive);
  const setCompare = useEditor((s) => s.setCompare);
  const setRegionLock = useEditor((s) => s.setRegionLock);

  const [passo, setPasso] = useState<Passo>("ajuste");

  // Ao abrir pelos botões diretos de modo (Harmonização/Realce), o modo já vem escolhido:
  // entra direto no passo de ajuste. O link "ver os dois modos" volta à tela de estado da arte.
  useEffect(() => {
    if (open) setPasso("ajuste");
  }, [open]);

  // formato + medidas derivados dos landmarks já detectados (memo — não recalcula por render)
  const derivado = useMemo(() => {
    const det = frontal.detect;
    if (!det) return null;
    const w = det.imageWidth, h = det.imageHeight;
    const formato = classifyFaceShape(det.landmarks, w, h);
    const medidas = medidasHarmonicas(det.landmarks, w, h);
    return { formato, medidas, w, h, landmarks: det.landmarks };
  }, [frontal.detect]);

  const plano = useMemo(() => {
    if (!derivado) return null;
    const { medidas, formato } = derivado;
    const args = [medidas, paciente.sexo, paciente.etnia, formato.dominante] as const;
    return modo === "realce"
      ? planoRealce(...args, realceIntensidade)
      : planoHarmonizacao(...args);
  }, [derivado, paciente.sexo, paciente.etnia, modo, realceIntensidade]);

  const faixasHarmonicas = useMemo(
    () => (plano ? perfilHarmonico(plano.perfil) : null),
    [plano],
  );

  const aplicarPrevia = () => {
    if (!plano || !derivado) return;
    const edits = morphEditsFromPlano(plano.correcoes, derivado.landmarks, derivado.w, derivado.h);
    // No modo prévia mostramos os PONTOS DE CONTROLE estratégicos (ancorados na malha),
    // não a nuvem de sítios de injeção — poucos pontos, nos lugares que remodelam o rosto.
    setRegionLock(false);
    loadEdits(edits, [MORPH_CONTROL_ID]);
    setEditorActive(true);
    setCompare(100); // mostra o "depois"; o slider Antes↔Depois revela a diferença
    setOpen(false);
  };

  if (!open) return null;

  const escolher = (m: ModoOperacao) => { setModo(m); setPasso("ajuste"); };

  return (
    <div className="modal-backdrop" onClick={() => setOpen(false)}>
      <div className="modal settings-modal wizard-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="settings-top">
          <h2>Wizard de dois modos {passo !== "arte" && <span className="wizard-mode-badge">{modo === "realce" ? "Realce" : "Harmonização"}</span>}</h2>
          <button className="tool" onClick={() => setOpen(false)}>Fechar</button>
        </div>

        {!derivado && (
          <p className="modal-lead">Carregue e analise a foto frontal para usar o wizard — ele depende dos landmarks detectados.</p>
        )}

        {/* ---- Passo 1: estado da arte ---- */}
        {passo === "arte" && (
          <div className="wizard-body">
            <p className="modal-lead">
              Escolha o padrão de trabalho para este paciente. Os dois modos usam a mesma máquina de
              medição e os mesmos limites de dose — muda apenas o <strong>alvo</strong> de cada métrica.
              Nenhum modo reduz o rosto a um escore de beleza.
            </p>
            <div className="wizard-cards">
              <div className="wizard-card wizard-card-1">
                <h3>Modo 1 — Harmonização</h3>
                <p>Traz cada métrica em desvio até a <strong>faixa harmônica do próprio perfil</strong>
                  (sexo, etnia, formato do rosto), movendo o mínimo necessário. <strong>Preserva
                  identidade.</strong> É o regime clinicamente defensável e o padrão recomendado.</p>
                <p className="wizard-ref">Base: antropometria de Farkas + averageness (Langlois &amp; Roggman, 1990).
                  Evita o ideal único da máscara de Marquardt (refutada por Holland, 2008).</p>
              </div>
              <div className="wizard-card wizard-card-2">
                <h3>Modo 2 — Realce</h3>
                <p>A pedido do paciente e sob sua decisão, permite ir <strong>além da faixa</strong> na
                  direção de realce, com <strong>intensidade graduável</strong>, saturando num teto de
                  plausibilidade para não gerar resultado não-natural.</p>
                <p className="wizard-ref">Base: vetor de atratividade morfométrico — estado da arte
                  data-driven, mas que <strong>herda o viés dos dados</strong>. Por isso é opt-in e limitado.</p>
              </div>
            </div>
            <div className="modal-actions">
              <button className="btn-primary" disabled={!derivado} onClick={() => setPasso("escolha")}>Continuar</button>
            </div>
          </div>
        )}

        {/* ---- Passo 2: escolha do modo ---- */}
        {passo === "escolha" && derivado && (
          <div className="wizard-body">
            <p className="modal-lead">
              Formato de rosto detectado: <strong>{NOME_FORMATO[derivado.formato.dominante]}</strong>
              {" "}<span className="wizard-pureza">(nitidez do formato: {(derivado.formato.pureza * 100).toFixed(0)}%)</span>.
              As faixas harmônicas são condicionadas a este formato e ao perfil do paciente.
            </p>
            <div className="wizard-choice">
              <button className="wizard-choice-btn wizard-card-1" onClick={() => escolher("harmonizacao")}>
                <strong>Modo 1 — Harmonização</strong>
                <span>Recomendado · preserva identidade</span>
              </button>
              <button className="wizard-choice-btn wizard-card-2" onClick={() => escolher("realce")}>
                <strong>Modo 2 — Realce</strong>
                <span>Além do padrão · a pedido</span>
              </button>
            </div>
            <div className="modal-actions">
              <button className="tool" onClick={() => setPasso("arte")}>Voltar</button>
            </div>
          </div>
        )}

        {/* ---- Passo 3: ajuste (intensidade Modo 2 + simetria) ---- */}
        {passo === "ajuste" && derivado && (
          <div className="wizard-body">
            <div className="wizard-mode-switch">
              <button className={`wizard-seg ${modo === "harmonizacao" ? "on" : ""}`} onClick={() => setModo("harmonizacao")}>Harmonização</button>
              <button className={`wizard-seg ${modo === "realce" ? "on" : ""}`} onClick={() => setModo("realce")}>Realce</button>
              <button className="wizard-link" onClick={() => setPasso("arte")}>ver os dois modos ↗</button>
            </div>
            {modo === "realce" ? (
              <>
                <p className="modal-lead">Intensidade do realce — de 0% (idêntico à harmonização) ao teto de plausibilidade.</p>
                <div className="wizard-slider">
                  <input type="range" min={0} max={100} value={Math.round(realceIntensidade * 100)}
                    onChange={(e) => setRealceIntensidade(Number(e.target.value) / 100)} />
                  <span className="wizard-slider-val">{Math.round(realceIntensidade * 100)}%</span>
                </div>
              </>
            ) : (
              <p className="modal-lead">Modo 1 corrige apenas o que está fora da faixa harmônica, no mínimo necessário.</p>
            )}
            <label className="wizard-check">
              <input type="checkbox"
                checked={mirrorSuavizacao ?? (modo === "harmonizacao")}
                onChange={(e) => setMirrorSuavizacao(e.target.checked)} />
              Espelhar automaticamente a suavização para o lado homólogo
              <span className="wizard-hint">{modo === "harmonizacao" ? "(recomendado neste modo)" : "(opcional — o realce pode ser assimétrico)"}</span>
            </label>
            <div className="modal-actions">
              <button className="tool" onClick={() => setPasso("escolha")}>Voltar</button>
              <button className="btn-primary" onClick={() => setPasso("resumo")}>Ver plano</button>
            </div>
          </div>
        )}

        {/* ---- Passo 4: resumo por métrica/região ---- */}
        {passo === "resumo" && plano && (
          <div className="wizard-body">
            <p className="modal-lead">
              Plano <strong>{modo === "realce" ? `Realce (${Math.round(realceIntensidade * 100)}%)` : "Harmonização"}</strong>
              {" "}— {plano.metricasForaDaFaixa} métrica(s) fora da faixa. Correções <strong>por métrica e região</strong>, nunca um escore único.
            </p>
            <table className="wizard-table">
              <thead><tr><th>Métrica</th><th>Como está</th><th>Padrão (faixa do perfil)</th><th>O que fazer</th></tr></thead>
              <tbody>
                {plano.correcoes.map((c) => {
                  const fx = faixasHarmonicas ? faixasHarmonicas[c.metrica] : null;
                  const conduta = c.dentroDaFaixa ? "—" : CONDUTA[c.metrica]?.[c.direcao === "aumentar" ? "aumentar" : "reduzir"];
                  return (
                    <tr key={c.metrica} className={c.dentroDaFaixa ? "wizard-row-ok" : ""}>
                      <td>{NOME_METRICA[c.metrica]}</td>
                      <td>
                        {c.valorAtual.toFixed(2)}
                        {!c.dentroDaFaixa && <span className="wizard-delta"> ({c.deltaRelativo > 0 ? "+" : ""}{(c.deltaRelativo * 100).toFixed(0)}%)</span>}
                      </td>
                      <td>{fx ? `${fx.min.toFixed(2)}–${fx.max.toFixed(2)}` : "—"}</td>
                      <td>{c.dentroDaFaixa ? <span className="wizard-ok-tag">dentro do padrão</span> : conduta}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="wizard-foot">
              As faixas são calibração provisória (requerem coorte real). A dose de cada procedimento
              segue limitada pelos tetos de segurança já existentes no sistema.
            </p>
            <div className="modal-actions">
              <button className="tool" onClick={() => setPasso("ajuste")}>Ajustar</button>
              <button className="btn-primary" onClick={aplicarPrevia}>Aplicar prévia na foto →</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
