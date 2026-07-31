// Modo Apresentação (Fase 3 — experiência do PACIENTE): tela limpa, sem malha nem números crus,
// para o profissional mostrar ao paciente. Reusa a mesma montagem de análise do EssentialView, mas
// traduz para linguagem de paciente (buildPatientSummary) com selo de "simulação aproximada".
//
// ⛔ Guardrail (buildPatientSummary já garante): nada de "defeito/corrigir/nota". Só variação da
// média e "pontos para conversar".

import { useMemo, useState } from "react";
import { useSession } from "../store/session";
import { useSettings } from "../store/settings";
import { computeAngulosPerfil } from "../engine/geometry/angulos-perfil";
import { montarAnaliseAutomatica } from "../engine/suggest/autoanalise";
import { prioritizeFindings } from "../lib/priority-findings";
import { assessConsistency } from "../lib/capture-consistency";
import { buildPatientSummary } from "../lib/patient-summary";
import { computeMorphSimulacao } from "../lib/simular";
import { BeforeAfterCanvas } from "./BeforeAfterCanvas";
import { gerarResumoPacientePDF } from "../lib/resumo-paciente";
import { useAuth } from "../store/auth";

export function PresentationView({ onExit }: { onExit: () => void }) {
  const frontal = useSession((s) => s.frontal);
  const perfil = useSession((s) => s.perfil);
  const paciente = useSession((s) => s.paciente);
  const profilePoints = useSession((s) => s.profilePoints);
  const frontalReplicas = useSession((s) => s.frontalReplicas);
  const enabled = useSettings((s) => s.enabled);

  // mesma montagem do EssentialView — reusa o motor, não recalcula nada por conta própria
  const aspect = perfil.imageWidth && perfil.imageHeight ? perfil.imageWidth / perfil.imageHeight : 1;
  const angulos = perfil.imageUrl
    ? computeAngulosPerfil(profilePoints, paciente.sexo, paciente.etnia, aspect)
    : null;
  const analise = montarAnaliseAutomatica(frontal.metrics, angulos, enabled);
  const consistencia = assessConsistency(frontalReplicas);
  const achados = prioritizeFindings(analise, { consistencia });
  const primeiroNome = paciente.nome?.trim().split(/\s+/)[0] || undefined;
  const resumo = buildPatientSummary(achados, primeiroNome);

  // simulação REAL da harmonização/realce (mesmos edits do editor) para o comparador antes/depois.
  // A intensidade é escolhida pelo profissional (Sutil→Marcante); o realce SEMPRE satura no teto de
  // plausibilidade da região (nunca extrapola o realista). Só com rosto detectado.
  const [intensidade, setIntensidade] = useState(0.55);
  const sim = useMemo(
    () => (frontal.detect ? computeMorphSimulacao(intensidade) : null),
    [frontal.detect, intensidade],
  );
  const temSimulacao = !!(sim && sim.edits.length && frontal.detect && frontal.imageUrl);
  const NIVEIS: Array<{ v: number; label: string }> = [
    { v: 0.25, label: "Sutil" },
    { v: 0.55, label: "Médio" },
    { v: 0.85, label: "Marcante" },
  ];

  return (
    <div className="presentation-view">
      <div className="presentation-selo" role="note">
        🛈 {resumo.selo}
      </div>

      <div className="presentation-body">
        {temSimulacao ? (
          <div className="presentation-ba">
            <BeforeAfterCanvas
              imageUrl={frontal.imageUrl!}
              landmarks={frontal.detect!.landmarks}
              edits={sim!.edits}
              labelAntes="Hoje"
              labelDepois="Prévia"
            />
            <div className="presentation-ba-intens" role="group" aria-label="Intensidade da prévia">
              <span>Intensidade</span>
              {NIVEIS.map((n) => (
                <button
                  key={n.label}
                  className={Math.abs(intensidade - n.v) < 0.01 ? "on" : ""}
                  onClick={() => setIntensidade(n.v)}
                >
                  {n.label}
                </button>
              ))}
            </div>
            <p className="presentation-ba-nota">
              Prévia aproximada — arraste para comparar. Sempre dentro do que é plausível; o resultado
              real depende da avaliação e do procedimento.
            </p>
          </div>
        ) : (
          <figure className="presentation-photo">
            {frontal.imageUrl ? (
              <img src={frontal.imageUrl} alt="Sua foto" />
            ) : (
              <div className="presentation-photo-empty">Sem foto</div>
            )}
          </figure>
        )}

        <div className="presentation-text">
          <p className="presentation-intro">{resumo.intro}</p>
          <p className="presentation-confianca">{resumo.confiancaTexto}</p>

          {resumo.tudoNaFaixa ? (
            <p className="presentation-ok">{resumo.rodape}</p>
          ) : (
            <>
              <h3 className="presentation-h">Pontos para conversar</h3>
              <ul className="presentation-pontos">
                {resumo.pontos.map((p, i) => (
                  <li key={`${p.regiao}-${i}`} className={p.destaque ? "destaque" : ""}>
                    {p.texto}
                  </li>
                ))}
              </ul>
              <p className="presentation-rodape">{resumo.rodape}</p>
            </>
          )}
        </div>
      </div>

      <div className="presentation-actions">
        <button
          className="presentation-pdf"
          onClick={() =>
            void gerarResumoPacientePDF({
              resumo,
              pacienteNome: paciente.nome || undefined,
              profissional: useAuth.getState().perfil ?? undefined,
            })
          }
        >
          📄 Levar resumo (PDF)
        </button>
        <button className="presentation-back" onClick={onExit}>
          ✕ Encerrar apresentação
        </button>
      </div>
    </div>
  );
}
