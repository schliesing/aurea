// Tela de captura: identificação mínima do paciente + upload das duas fotos
// (frontal e perfil). Cada upload dispara a detecção MediaPipe em runtime. Quando a
// frontal estiver pronta, libera a entrada no workstation de análise.

import { useEffect, useState } from "react";
import type { Etnia, SexoBiologico, ViewKind } from "../types";
import { useSession } from "../store/session";
import { preloadLandmarker } from "../engine/mediapipe/landmarker";
import { idadeAnos } from "../lib/age";
import { assessCaptureQuality } from "../lib/capture-quality";
import { ConsistencyPanel } from "./ConsistencyPanel";
import { Disclaimer } from "./Disclaimer";

function loadImage(file: File): Promise<{ image: HTMLImageElement; url: string }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => resolve({ image, url });
    image.onerror = () => reject(new Error("Falha ao carregar a imagem."));
    image.src = url;
  });
}

function Dropzone({ kind, label, hint }: { kind: ViewKind; label: string; hint: string }) {
  const analyzeView = useSession((s) => s.analyzeView);
  const view = useSession((s) => (kind === "frontal" ? s.frontal : s.perfil));
  const quality = view.imageUrl
    ? assessCaptureQuality({
        kind,
        width: view.imageWidth,
        height: view.imageHeight,
        faceDetected: !!view.detect,
        pose: view.detect?.pose,
      })
    : null;

  const onFile = async (file?: File) => {
    if (!file) return;
    const { image, url } = await loadImage(file);
    await analyzeView(kind, image, url);
  };

  // "sem-rosto" na FRONTAL é problema real; no PERFIL é o esperado (perfil real não tem
  // rosto frontal detectável — a análise segue por pontos cefalométricos automáticos).
  const statusLabel: Record<string, string> = {
    vazia: hint,
    detectando: "Detectando…",
    pronta: quality ? `${quality.label}${quality.issues[0] ? ` — ${quality.issues[0]}` : ""}` : "Rosto detectado ✓",
    "sem-rosto":
      kind === "frontal"
        ? "Nenhum rosto detectado — confira enquadramento e iluminação"
        : "Perfil carregado ✓ — pontos marcados automaticamente na análise",
    erro: view.erro ?? "Erro",
  };
  // perfil sem rosto frontal NÃO é erro → usa o visual de "pronta" (verde), não o vermelho
  const statusClass =
    quality?.level === "bloqueada"
      ? "erro"
      : quality?.level === "atencao"
        ? "sem-rosto"
        : view.status === "sem-rosto" && kind !== "frontal"
          ? "pronta"
          : view.status;

  return (
    <label
      className={`drop ${statusClass}`}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void onFile(e.dataTransfer.files?.[0]);
      }}
    >
      {view.imageUrl ? (
        <img className="drop-preview" src={view.imageUrl} alt={`Pré-visualização ${label}`} />
      ) : (
        <div className="drop-icon" aria-hidden>＋</div>
      )}
      <strong>{label}</strong>
      <span className={`drop-status ${statusClass}`}>{statusLabel[view.status]}</span>
      <input
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => void onFile(e.target.files?.[0] ?? undefined)}
      />
    </label>
  );
}

export function UploadScreen({ onDone }: { onDone: () => void }) {
  const paciente = useSession((s) => s.paciente);
  const setPaciente = useSession((s) => s.setPaciente);
  const analyzeView = useSession((s) => s.analyzeView);
  const frontal = useSession((s) => s.frontal);
  const [delegate] = useState<string | null>(null);
  const [loadingModel, setLoadingModel] = useState(false);

  useEffect(() => {
    preloadLandmarker(); // aquece o modelo enquanto preenche a ficha
  }, []);

  // Paciente modelo (demo): rosto que precisa de procedimentos, frontal + perfil prontos.
  const usarModelo = async () => {
    setLoadingModel(true);
    try {
      setPaciente({ nome: "Paciente modelo", sexo: "f", etnia: "caucasian" });
      const fontes: Array<[ViewKind, string]> = [
        ["frontal", "/modelo/frontal.png"],
        ["perfil-direito", "/modelo/perfil.jpg"],
      ];
      for (const [kind, src] of fontes) {
        const blob = await fetch(src).then((r) => r.blob());
        const { image, url } = await loadImage(new File([blob], "modelo", { type: blob.type }));
        await analyzeView(kind, image, url);
      }
      onDone();
    } finally {
      setLoadingModel(false);
    }
  };

  const qualidadeFrontal = frontal.imageUrl
    ? assessCaptureQuality({
        kind: "frontal",
        width: frontal.imageWidth,
        height: frontal.imageHeight,
        faceDetected: !!frontal.detect,
        pose: frontal.detect?.pose,
      })
    : null;
  const podeAbrir = frontal.status === "pronta" && qualidadeFrontal?.canAnalyze === true;

  return (
    <div className="upload">
      <div className="upload-card">
        <h1>Nova análise facial</h1>
        <p className="upload-lead">
          Identifique o paciente e carregue uma foto <strong>frontal</strong> e uma de{" "}
          <strong>perfil</strong>. O rosto é processado no próprio dispositivo.
        </p>

        <details className="capture-guide" open>
          <summary>Protocolo rápido de captura</summary>
          <ul>
            <li>Luz uniforme de frente, sem filtro, sombra forte ou contraluz.</li>
            <li>Expressão neutra, boca relaxada, olhos abertos e cabelo fora do contorno.</li>
            <li>Frontal: câmera na altura dos olhos e rosto reto. Perfil: aproximadamente 90°.</li>
            <li>Use imagem nítida com pelo menos 720 px no menor lado.</li>
          </ul>
        </details>

        <button className="model-btn" onClick={usarModelo} disabled={loadingModel}>
          {loadingModel ? "Carregando paciente modelo…" : "⚡ Usar paciente modelo (demo)"}
        </button>

        <div className="upload-form">
          <label>
            Nome / identificação
            <input
              value={paciente.nome}
              onChange={(e) => setPaciente({ nome: e.target.value })}
              placeholder="Ex.: Paciente 001"
            />
          </label>
          <label>
            Sexo biológico (calibra escala e faixas)
            <select
              value={paciente.sexo}
              onChange={(e) => setPaciente({ sexo: e.target.value as SexoBiologico })}
            >
              <option value="outro">Não informar</option>
              <option value="f">Feminino</option>
              <option value="m">Masculino</option>
            </select>
          </label>
          <label>
            Data de nascimento (opcional — habilita aviso clínico de idade)
            <input
              type="date"
              value={paciente.dataNascimento ?? ""}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(e) => setPaciente({ dataNascimento: e.target.value || undefined })}
            />
            {(() => {
              // eco imediato da idade calculada — pega erro de digitação do ano na hora
              // (ex.: 2015 no lugar de 1985 viraria "11 anos" espalhado pelo sistema).
              const idade = idadeAnos(paciente.dataNascimento);
              if (idade == null) return null;
              const suspeita = idade < 16 || idade > 95;
              return (
                <span className={`age-inline ${suspeita ? "warn" : ""}`}>
                  Idade calculada: <strong>{idade} anos</strong>
                  {suspeita ? " — confira se a data está certa" : ""}
                </span>
              );
            })()}
          </label>
          <label>
            Etnia (opcional — só ajusta faixas de referência)
            <select
              value={paciente.etnia}
              onChange={(e) => setPaciente({ etnia: e.target.value as Etnia })}
            >
              <option value="nao_informado">Não informar</option>
              <option value="caucasian">Caucasiana</option>
              <option value="east_asian">Leste-asiática</option>
              <option value="african">Africana / negra</option>
              <option value="mena">Oriente Médio / Norte da África</option>
              <option value="south_asian">Sul-asiática</option>
              <option value="latino">Latina</option>
            </select>
          </label>
        </div>

        <div className="upload-drops">
          <Dropzone kind="frontal" label="Foto frontal" hint="clique ou arraste" />
          <Dropzone kind="perfil-direito" label="Foto de perfil" hint="clique ou arraste" />
        </div>

        <ConsistencyPanel />

        <Disclaimer compact />

        <div className="upload-actions">
          {qualidadeFrontal && (
            <span className={`capture-result ${qualidadeFrontal.level}`}>
              Frontal: {qualidadeFrontal.label}
            </span>
          )}
          {delegate && <span className="hint">Processamento: {delegate}</span>}
          <button className="btn-primary" disabled={!podeAbrir} onClick={onDone}>
            Abrir análise →
          </button>
        </div>
      </div>
    </div>
  );
}
