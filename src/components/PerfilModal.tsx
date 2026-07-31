// Perfil da clínica do próprio profissional: os dados que marcam o laudo PDF (nome da
// clínica, CNPJ, responsável técnico, registro do conselho, contato e logotipo). Segue o
// mesmo padrão visual dos outros modais (AdminModal/SettingsModal). Aparece também no
// onboarding (1º login, perfil ainda vazio) — nesse caso é DISPENSÁVEL ("preencher depois").

import { useEffect, useRef, useState } from "react";
import { useUi } from "../store/ui";
import { useAuth } from "../store/auth";
import { salvarMeuPerfil, type PerfilInput, type PerfilProfissional } from "../lib/api";

// Reduz a imagem escolhida para no máximo LADO_MAX px (mantém proporção) e devolve um
// data URL PNG. Mantém o logo leve, bem abaixo do limite do backend (~500KB).
const LADO_MAX = 256;

function fileParaLogoDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("falha ao ler o arquivo"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("arquivo não é uma imagem válida"));
      img.onload = () => {
        const escala = Math.min(1, LADO_MAX / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * escala));
        const h = Math.max(1, Math.round(img.height * escala));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("canvas indisponível"));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/png"));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

const VAZIO: PerfilInput = {
  nomeClinica: "",
  cnpj: "",
  responsavelTecnico: "",
  registroConselho: "",
  telefone: "",
  endereco: "",
  emailContato: "",
  logoDataUrl: null,
};

function fromPerfil(p: PerfilProfissional | null): PerfilInput {
  if (!p) return { ...VAZIO };
  return {
    nomeClinica: p.nomeClinica ?? "",
    cnpj: p.cnpj ?? "",
    responsavelTecnico: p.responsavelTecnico ?? "",
    registroConselho: p.registroConselho ?? "",
    telefone: p.telefone ?? "",
    endereco: p.endereco ?? "",
    emailContato: p.emailContato ?? "",
    logoDataUrl: p.logoDataUrl ?? null,
  };
}

export function PerfilModal() {
  const open = useUi((s) => s.perfilOpen);
  const setOpen = useUi((s) => s.setPerfilOpen);
  const perfil = useAuth((s) => s.perfil);
  const setPerfilStore = useAuth((s) => s.setPerfil);

  // onboarding = perfil nunca preenchido (perfilCompletoEm nulo). Modo dispensável.
  const onboarding = !!perfil && perfil.perfilCompletoEm == null;

  const [form, setForm] = useState<PerfilInput>(() => fromPerfil(perfil));
  const [erro, setErro] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // ao (re)abrir, espelha o perfil atual do store no formulário
  useEffect(() => {
    if (open) {
      setForm(fromPerfil(perfil));
      setErro(null);
      setMsg(null);
    }
  }, [open, perfil]);

  if (!open) return null;

  const set = (patch: Partial<PerfilInput>) => setForm((f) => ({ ...f, ...patch }));

  const escolherLogo = async (file: File | undefined) => {
    if (!file) return;
    setErro(null);
    try {
      const dataUrl = await fileParaLogoDataUrl(file);
      set({ logoDataUrl: dataUrl });
    } catch (e) {
      setErro(e instanceof Error ? e.message : "não foi possível carregar a imagem");
    }
  };

  const salvar = async () => {
    setErro(null);
    setSalvando(true);
    try {
      const atualizado = await salvarMeuPerfil(form);
      setPerfilStore(atualizado);
      setMsg("Perfil salvo — já aparece nos seus próximos laudos.");
      setTimeout(() => {
        setMsg(null);
        setOpen(false);
      }, 1400);
    } catch (e) {
      setErro(e instanceof Error ? e.message.replace(/^API \d+ /, "") : "falha ao salvar");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={() => setOpen(false)}>
      <div className="modal settings-modal perfil-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="settings-top">
          <h2>Minha clínica</h2>
          <button className="tool" onClick={() => setOpen(false)}>Fechar</button>
        </div>

        <p className="modal-lead">
          {onboarding
            ? "Complete os dados da sua clínica — eles aparecem nos seus laudos (cabeçalho e rodapé). Você pode preencher depois."
            : "Estes dados marcam o cabeçalho e o rodapé dos laudos que você emite."}
        </p>

        {erro && <p className="admin-erro">{erro}</p>}
        {msg && <p className="admin-msg">{msg}</p>}

        <div className="admin-body">
          <div className="perfil-grid">
            <label className="login-field">
              <span>Nome da clínica</span>
              <input value={form.nomeClinica ?? ""} onChange={(e) => set({ nomeClinica: e.target.value })} placeholder="Clínica / nome fantasia" />
            </label>
            <label className="login-field">
              <span>CNPJ</span>
              <input value={form.cnpj ?? ""} onChange={(e) => set({ cnpj: e.target.value })} placeholder="00.000.000/0000-00" />
            </label>
            <label className="login-field">
              <span>Responsável técnico</span>
              <input value={form.responsavelTecnico ?? ""} onChange={(e) => set({ responsavelTecnico: e.target.value })} placeholder="Nome do profissional responsável" />
            </label>
            <label className="login-field">
              <span>Registro do conselho (CRO/CRM)</span>
              <input value={form.registroConselho ?? ""} onChange={(e) => set({ registroConselho: e.target.value })} placeholder="Ex.: CRO-SP 12345" />
            </label>
            <label className="login-field">
              <span>Telefone</span>
              <input value={form.telefone ?? ""} onChange={(e) => set({ telefone: e.target.value })} placeholder="(11) 90000-0000" />
            </label>
            <label className="login-field">
              <span>E-mail de contato</span>
              <input type="email" value={form.emailContato ?? ""} onChange={(e) => set({ emailContato: e.target.value })} placeholder="contato@clinica.com.br" />
            </label>
            <label className="login-field perfil-wide">
              <span>Endereço</span>
              <input value={form.endereco ?? ""} onChange={(e) => set({ endereco: e.target.value })} placeholder="Rua, número — bairro, cidade/UF" />
            </label>
          </div>

          <div className="admin-card perfil-logo">
            <span className="rail-cap">Logotipo</span>
            <div className="perfil-logo-row">
              {form.logoDataUrl ? (
                <img className="perfil-logo-preview" src={form.logoDataUrl} alt="Prévia do logotipo" />
              ) : (
                <div className="perfil-logo-vazio">sem logo</div>
              )}
              <div className="perfil-logo-ctl">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  style={{ display: "none" }}
                  onChange={(e) => void escolherLogo(e.target.files?.[0])}
                />
                <button className="btn-soft" type="button" onClick={() => fileRef.current?.click()}>
                  {form.logoDataUrl ? "Trocar logo" : "Enviar logo"}
                </button>
                {form.logoDataUrl && (
                  <button className="link-btn" type="button" onClick={() => set({ logoDataUrl: null })}>
                    Remover
                  </button>
                )}
                <p className="region-note small">A imagem é reduzida para ~{LADO_MAX}px antes de salvar.</p>
              </div>
            </div>
          </div>

          <div className="perfil-actions">
            {onboarding && (
              <button className="link-btn" type="button" onClick={() => setOpen(false)} disabled={salvando}>
                Preencher depois
              </button>
            )}
            <button className="btn-primary" type="button" onClick={() => void salvar()} disabled={salvando}>
              {salvando ? "Salvando…" : "Salvar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
