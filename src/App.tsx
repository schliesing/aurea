// Orquestra o fluxo: consentimento → captura → workstation de análise.
// Workstation = trilho (fluxo) + toolbar (overlays) + dois visualizadores ampliados
// (frontal | perfil) + painel de regiões + rodapé com disclaimer. Modo apresentação
// esconde os painéis e deixa só os rostos (tela cheia para o paciente acompanhar).

import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { ConsentModal, CONSENT_VERSION } from "./components/ConsentModal";
import { LoginScreen } from "./components/LoginScreen";
import { SignupScreen } from "./components/SignupScreen";
import { SubscribeScreen } from "./components/SubscribeScreen";
import { UploadScreen } from "./components/UploadScreen";
import { PresentationView } from "./components/PresentationView";
import { FlowRail } from "./components/FlowRail";
import { FaceViewer } from "./components/FaceViewer";
import { EssentialView } from "./components/EssentialView";
import { RegionsPanel } from "./components/RegionsPanel";
import { SettingsModal } from "./components/SettingsModal";
import { HistoryModal } from "./components/HistoryModal";
import { AdminModal } from "./components/AdminModal";
import { PerfilModal } from "./components/PerfilModal";
import { AnaliseAutomaticaModal } from "./components/AnaliseAutomaticaModal";
import { ChecklistModal } from "./components/ChecklistModal";
import { ModeWizard } from "./components/ModeWizard";
import { ChangePasswordModal } from "./components/ChangePasswordModal";
import { Disclaimer } from "./components/Disclaimer";
import { postConsent } from "./lib/api";
import { track, marcarInicioSessao } from "./lib/telemetria";

// O editor carrega o three.js — só baixa quando o profissional abre o modo Editor.
const LiquifyEditor = lazy(() =>
  import("./components/LiquifyEditor").then((m) => ({ default: m.LiquifyEditor })),
);
import { useSession } from "./store/session";
import { useUi } from "./store/ui";
import { useEditor } from "./store/editor";
import { useAuth } from "./store/auth";
import { useBilling, isSubscriptionBlocking } from "./store/billing";

type Step = "consent" | "upload" | "analyze";
type AuthMode = "login" | "signup";

export default function App() {
  const [step, setStep] = useState<Step>("consent");
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  // retorno do Checkout do Stripe (success_url/cancel_url → /?assinatura=ok|cancelada)
  const [retornoAssinatura, setRetornoAssinatura] = useState<"ok" | "cancelada" | null>(null);
  const token = useAuth((s) => s.token);
  const mustChangePw = useAuth((s) => s.prof?.mustChangePw);
  const billingStatus = useBilling((s) => s.status);
  const billingLoaded = useBilling((s) => s.loaded);
  const frontal = useSession((s) => s.frontal);
  const perfil = useSession((s) => s.perfil);
  const reset = useSession((s) => s.reset);
  const {
    presentationMode,
    activeView,
    railCollapsed,
    regionsCollapsed,
    focusMode,
    essencialMode,
    startScan,
    endScan,
    resetViewport,
    setActiveView,
    togglePresentation,
    setFocusMode,
    setRailCollapsed,
    setRegionsCollapsed,
    setEssencialMode,
  } = useUi();
  const editorActive = useEditor((s) => s.active);
  // Perfil da CLÍNICA (marca os laudos) — distinto do `perfil` acima, que são os pontos do
  // perfil facial. Carregado uma vez após login; se nunca foi preenchido, abre o onboarding.
  const perfilClinica = useAuth((s) => s.perfil);
  const loadPerfil = useAuth((s) => s.loadPerfil);
  const setPerfilOpen = useUi((s) => s.setPerfilOpen);
  const setAnaliseAutoOpen = useUi((s) => s.setAnaliseAutoOpen);
  const setWizardOpen = useUi((s) => s.setWizardOpen);
  const setModo = useSession((s) => s.setModo);
  const onboardingOfertado = useRef(false);
  const prevPanels = useRef<{ rail: boolean; regions: boolean } | null>(null);
  const prevPanelsAnalise = useRef<{ rail: boolean; regions: boolean } | null>(null);

  // EDITOR = prioridade máxima pro ROSTO (2026-07-06, auditoria de design): entrar no editor
  // auto-colapsa os dois painéis laterais (análise/menu não são acionáveis durante a edição);
  // sair restaura o estado que o profissional tinha antes.
  useEffect(() => {
    if (editorActive) {
      prevPanels.current = {
        rail: useUi.getState().railCollapsed,
        regions: useUi.getState().regionsCollapsed,
      };
      setRailCollapsed(true);
      setRegionsCollapsed(true);
    } else if (prevPanels.current) {
      setRailCollapsed(prevPanels.current.rail);
      setRegionsCollapsed(prevPanels.current.regions);
      prevPanels.current = null;
    }
  }, [editorActive, setRailCollapsed, setRegionsCollapsed]);

  // PRIORIDADE DA IMAGEM (princípio recorrente do Rafa): na workstation de análise o ROSTO é
  // soberano — a imagem tem prioridade sobre ferramentas e diagnósticos. Ao ENTRAR na análise, os
  // painéis laterais (menu à esquerda + regiões à direita) retraem para as tiras da borda; o
  // profissional expande o que precisar e retrai de novo, sem que a informação invada a imagem.
  // Cobre o ESSENCIAL e a BANCADA AVANÇADA (o editor tem o colapso próprio acima). Restaura ao SAIR
  // da análise (nova sessão), preservando a preferência de layout fora do palco.
  useEffect(() => {
    if (step === "analyze") {
      if (!prevPanelsAnalise.current) {
        prevPanelsAnalise.current = {
          rail: useUi.getState().railCollapsed,
          regions: useUi.getState().regionsCollapsed,
        };
        setRailCollapsed(true);
        setRegionsCollapsed(true);
      }
    } else if (prevPanelsAnalise.current) {
      setRailCollapsed(prevPanelsAnalise.current.rail);
      setRegionsCollapsed(prevPanelsAnalise.current.regions);
      prevPanelsAnalise.current = null;
    }
  }, [step, setRailCollapsed, setRegionsCollapsed]);

  // ESC sai do modo apresentação (que esconde os painéis e o botão da toolbar).
  useEffect(() => {
    if (!presentationMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") togglePresentation();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [presentationMode, togglePresentation]);

  // ESC sai do modo foco (redundância p/ quando a tela cheia real não estiver ativa — se
  // estiver, o próprio navegador captura o ESC e dispara o fullscreenchange abaixo).
  useEffect(() => {
    if (!focusMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFocusMode(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focusMode, setFocusMode]);

  // Se o usuário sair da tela cheia pelo navegador (ESC/F11) estando no foco, desliga o foco
  // (restaura os painéis). Sempre montado; lê o estado atual via getState p/ não re-assinar.
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && useUi.getState().focusMode) {
        useUi.getState().setFocusMode(false);
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // Dispara o "scan" (1×) ao entrar na análise.
  useEffect(() => {
    if (step !== "analyze") return;
    resetViewport();
    startScan();
    // telemetria (Fase 4): marca o início da consulta e conta a sessão. Sem PII.
    marcarInicioSessao();
    track("sessao_iniciada", { temPerfil: !!perfil.imageUrl });
    const t = setTimeout(endScan, 1800);
    return () => clearTimeout(t);
  }, [step, startScan, endScan, resetViewport]);

  // telemetria (Fase 4): registra a abertura do Modo Apresentação (uso da feature p/ o paciente).
  useEffect(() => {
    if (presentationMode) track("apresentacao_aberta");
  }, [presentationMode]);

  // Onboarding do perfil da clínica: depois do login (sem senha provisória pendente),
  // carrega o perfil; se nunca foi preenchido (perfilCompletoEm nulo), abre o modal uma vez.
  // Dispensável — o usuário pode fechar; não reabre na mesma sessão (onboardingOfertado).
  useEffect(() => {
    if (!token || mustChangePw) return;
    let vivo = true;
    void (async () => {
      const p = perfilClinica ?? (await loadPerfil());
      if (!vivo || onboardingOfertado.current) return;
      if (p && p.perfilCompletoEm == null) {
        onboardingOfertado.current = true;
        setPerfilOpen(true);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [token, mustChangePw, perfilClinica, loadPerfil, setPerfilOpen]);

  // sem sessão → volta ao modo login (evita reabrir o cadastro após um logout)
  useEffect(() => {
    if (!token) setAuthMode("login");
  }, [token]);

  // após o login (sem senha provisória pendente), carrega o status da assinatura. reset() zera
  // o cache do usuário anterior; refresh() sempre marca loaded (fail-open se o backend cair).
  useEffect(() => {
    if (!token || mustChangePw) return;
    useBilling.getState().reset();
    void useBilling.getState().refresh();
  }, [token, mustChangePw]);

  // lê o retorno do Checkout do Stripe (uma vez) e limpa a querystring da barra de endereço
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const a = params.get("assinatura");
    if (a === "ok" || a === "cancelada") {
      setRetornoAssinatura(a);
      params.delete("assinatura");
      const q = params.toString();
      window.history.replaceState({}, "", window.location.pathname + (q ? `?${q}` : ""));
    }
  }, []);

  // após pagar, o webhook do Stripe leva alguns segundos p/ marcar "active" no banco. Poll curto
  // do status até ativar (ou desistir) — o portão de assinatura se abre sozinho quando ativa.
  useEffect(() => {
    if (retornoAssinatura !== "ok" || !token) return;
    let vivo = true;
    let timer = 0;
    let tries = 0;
    const tick = async () => {
      if (!vivo) return;
      tries += 1;
      const st = await useBilling.getState().refresh();
      if (!vivo) return;
      if ((st && st.active) || tries >= 6) return; // ativou (portão abre) ou desiste
      timer = window.setTimeout(tick, 2500);
    };
    timer = window.setTimeout(tick, 1500);
    return () => {
      vivo = false;
      window.clearTimeout(timer);
    };
  }, [retornoAssinatura, token]);

  // barreira de autenticação: sem sessão válida → login ou cadastro
  if (!token) {
    return authMode === "signup" ? (
      <SignupScreen onAuthed={() => setStep("consent")} onBackToLogin={() => setAuthMode("login")} />
    ) : (
      <LoginScreen onAuthed={() => setStep("consent")} onWantSignup={() => setAuthMode("signup")} />
    );
  }
  // entrou com senha provisória (criada/resetada pelo admin) → trocar antes de seguir
  if (mustChangePw) {
    return <ChangePasswordModal />;
  }

  // portão de assinatura: espera o 1º carregamento do status (evita flash) e, com billing
  // ligado + assinatura inativa, trava o uso clínico na tela de assinar. Dormente = não trava.
  if (!billingLoaded) {
    return (
      <div className="login-wrap">
        <div className="login-card splash">Carregando…</div>
      </div>
    );
  }
  if (isSubscriptionBlocking(billingStatus)) {
    return (
      <SubscribeScreen
        notice={retornoAssinatura === "ok" ? "processando" : retornoAssinatura === "cancelada" ? "cancelada" : null}
      />
    );
  }

  if (step === "consent") {
    return (
      <ConsentModal
        onAccept={(finalidades) => {
          // registra o consentimento por finalidade (best-effort) e guarda o id para o save
          // amarrá-lo ao paciente (que só ganha id ao salvar).
          void postConsent(CONSENT_VERSION, finalidades).then((r) => {
            if (r) useSession.getState().setConsentId(r.consentId);
          });
          setStep("upload");
        }}
      />
    );
  }
  if (step === "upload") {
    return <UploadScreen onDone={() => setStep("analyze")} />;
  }

  return (
    <div
      className={`app ${presentationMode ? "presenting" : ""} ${focusMode ? "focus" : ""}`}
      style={
        {
          "--rail-col": railCollapsed ? "26px" : "210px",
          "--regions-col": regionsCollapsed ? "26px" : "288px",
        } as React.CSSProperties
      }
    >
      {railCollapsed ? (
        <button className="panel-strip strip-left" onClick={() => setRailCollapsed(false)} title="Mostrar menu">
          ›
        </button>
      ) : (
        <FlowRail
          onNewSession={() => {
            reset();
            setStep("upload");
          }}
          onCollapse={() => setRailCollapsed(true)}
        />
      )}

      <main className="main">
        {presentationMode && frontal.metrics ? (
          <PresentationView onExit={togglePresentation} />
        ) : editorActive ? (
          <Suspense fallback={<div className="editor-empty">Carregando editor…</div>}>
            <LiquifyEditor />
          </Suspense>
        ) : essencialMode && frontal.metrics ? (
          <EssentialView />
        ) : (
          <div className="stage-wrap">
            <div className="view-switch">
              <button
                className={activeView === "frontal" ? "on" : ""}
                onClick={() => setActiveView("frontal")}
              >
                Frontal
              </button>
              <button
                className={activeView === "perfil" ? "on" : ""}
                onClick={() => setActiveView("perfil")}
              >
                Perfil
              </button>
              <button
                className="view-switch-auto"
                onClick={() => setAnaliseAutoOpen(true)}
                disabled={!frontal.metrics}
                title={
                  frontal.metrics
                    ? "Relatório automático região por região (vs. faixas de referência)"
                    : "Carregue a foto frontal para gerar a análise automática"
                }
              >
                Análise automática
              </button>
              <button
                className="view-switch-mode mode-harmonizacao"
                onClick={() => { setModo("harmonizacao"); setWizardOpen(true); }}
                disabled={!frontal.metrics}
                title={
                  frontal.metrics
                    ? "Modo 1 — Harmonização: prévia trazendo cada métrica à faixa do perfil"
                    : "Carregue a foto frontal para usar o modo Harmonização"
                }
              >
                Harmonização
              </button>
              <button
                className="view-switch-mode mode-realce"
                onClick={() => { setModo("realce"); setWizardOpen(true); }}
                disabled={!frontal.metrics}
                title={
                  frontal.metrics
                    ? "Modo 2 — Realce: prévia indo além da faixa, com intensidade graduável"
                    : "Carregue a foto frontal para usar o modo Realce"
                }
              >
                Realce
              </button>
              <button
                className="view-switch-essencial"
                onClick={() => setEssencialMode(true)}
                disabled={!frontal.metrics}
                title={
                  frontal.metrics
                    ? "Voltar ao modo essencial (achados prioritários)"
                    : "Carregue a foto frontal para usar o modo essencial"
                }
              >
                ◒ Essencial
              </button>
            </div>
            {activeView === "frontal" ? (
              <FaceViewer view={frontal} title="Frontal" />
            ) : (
              <FaceViewer view={perfil} title="Perfil direito" editable />
            )}
          </div>
        )}
        <footer className="main-foot">
          <Disclaimer compact />
        </footer>
      </main>

      {regionsCollapsed ? (
        <button
          className="panel-strip strip-right"
          onClick={() => setRegionsCollapsed(false)}
          title="Mostrar regiões"
        >
          ‹
        </button>
      ) : (
        <RegionsPanel onCollapse={() => setRegionsCollapsed(true)} />
      )}
      <SettingsModal />
      <HistoryModal />
      <AdminModal />
      <PerfilModal />
      <AnaliseAutomaticaModal />
      <ChecklistModal />
      <ModeWizard />
      {presentationMode && (
        <button className="presentation-exit" onClick={togglePresentation}>
          ✕ Sair da apresentação <kbd>ESC</kbd>
        </button>
      )}
      {focusMode && !presentationMode && (
        <button className="focus-exit" onClick={() => setFocusMode(false)}>
          ✕ Sair do foco <kbd>ESC</kbd>
        </button>
      )}
    </div>
  );
}
