// Repetição de capturas (Fase 1): tirar 2-3 fotos frontais da mesma pessoa e conferir se as
// medidas se repetem. Se uma métrica oscila muito entre as fotos, ela não é acionável — o
// painel orienta repetir/desconfiar. Consome o motor puro assessConsistency.

import { useState } from "react";
import { useSession } from "../store/session";
import { assessConsistency, type ConsistencyLevel } from "../lib/capture-consistency";

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Falha ao carregar a imagem."));
    image.src = url;
  });
}

const NIVEL_CLASSE: Record<ConsistencyLevel, string> = {
  consistente: "boa",
  moderada: "atencao",
  instavel: "bloqueada",
};
const MAX_CAPTURAS = 3;

export function ConsistencyPanel() {
  const frontalPronta = useSession((s) => s.frontal.status === "pronta" && !!s.frontal.metrics);
  const replicas = useSession((s) => s.frontalReplicas);
  const addFrontalReplica = useSession((s) => s.addFrontalReplica);
  const clearFrontalReplicas = useSession((s) => s.clearFrontalReplicas);
  const [analisando, setAnalisando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  if (!frontalPronta) return null;

  const cons = assessConsistency(replicas);
  const cheio = replicas.length >= MAX_CAPTURAS;

  const onAdd = async (file?: File) => {
    if (!file) return;
    setAviso(null);
    setAnalisando(true);
    try {
      const image = await loadImage(file);
      const ok = await addFrontalReplica(image, "");
      if (!ok) setAviso("Não detectei rosto nesta repetição — ela não entrou na comparação.");
    } catch (e) {
      setAviso(e instanceof Error ? e.message : "Falha ao analisar a repetição.");
    } finally {
      setAnalisando(false);
    }
  };

  return (
    <div className={`consistency-panel ${replicas.length >= 2 ? NIVEL_CLASSE[cons.nivelGeral] : ""}`}>
      <div className="consistency-head">
        <strong>Consistência entre capturas</strong>
        <span className="consistency-count">
          {replicas.length}/{MAX_CAPTURAS} foto{replicas.length === 1 ? "" : "s"}
        </span>
      </div>

      {replicas.length < 2 ? (
        <p className="consistency-hint">
          Tire 2 a 3 fotos frontais da mesma pessoa para conferir se as medidas se repetem. Medidas
          que mudam muito entre fotos não são confiáveis.
        </p>
      ) : (
        <>
          <p className="consistency-summary">{cons.resumo}</p>
          {cons.metricas.filter((m) => m.nivel !== "consistente").length > 0 && (
            <ul className="consistency-metrics">
              {cons.metricas
                .filter((m) => m.nivel !== "consistente")
                .map((m) => (
                  <li key={m.key} className={NIVEL_CLASSE[m.nivel]}>
                    <span>{m.label}</span>
                    <span className="consistency-spread">
                      {m.cvPct != null
                        ? `±${m.cvPct.toFixed(0)}% entre fotos`
                        : `variou ${m.amplitude.toFixed(1)}${m.unit ? ` ${m.unit}` : ""}`}
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </>
      )}

      {aviso && <p className="consistency-aviso">{aviso}</p>}

      <div className="consistency-actions">
        <label className={`btn-secondary ${cheio || analisando ? "disabled" : ""}`}>
          {analisando ? "Analisando…" : "＋ Adicionar repetição"}
          <input
            type="file"
            accept="image/*"
            hidden
            disabled={cheio || analisando}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = ""; // permite re-selecionar o mesmo arquivo
              void onAdd(f ?? undefined);
            }}
          />
        </label>
        {replicas.length > 1 && (
          <button className="btn-text" onClick={clearFrontalReplicas} disabled={analisando}>
            Recomeçar
          </button>
        )}
      </div>
    </div>
  );
}
