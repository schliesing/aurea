// Troca de senha obrigatória: aparece quando o profissional entrou com senha provisória
// (criada/resetada pelo admin). Não-dismissível até trocar. Usa a senha atual (a provisória)
// + uma nova (≥8). Ao concluir, limpa o flag e segue para o app.

import { useState } from "react";
import { trocarMinhaSenha } from "../lib/api";
import { clearMustChangePw } from "../store/auth";

export function ChangePasswordModal() {
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [conf, setConf] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);
    if (nova.length < 8) return setErro("A nova senha precisa ter ≥8 caracteres.");
    if (nova !== conf) return setErro("As senhas não conferem.");
    setBusy(true);
    try {
      await trocarMinhaSenha(atual, nova);
      clearMustChangePw();
    } catch (err) {
      setErro(err instanceof Error ? err.message.replace(/^API \d+ /, "") : "falha ao trocar a senha");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <form className="login-card" onSubmit={submit}>
        <h2>Defina sua senha</h2>
        <p className="region-note">
          Você entrou com uma senha provisória. Crie uma senha pessoal para continuar.
        </p>
        <label className="login-field">
          <span>Senha provisória (atual)</span>
          <input type="password" value={atual} onChange={(e) => setAtual(e.target.value)} autoFocus />
        </label>
        <label className="login-field">
          <span>Nova senha (≥8)</span>
          <input type="password" value={nova} onChange={(e) => setNova(e.target.value)} />
        </label>
        <label className="login-field">
          <span>Confirme a nova senha</span>
          <input type="password" value={conf} onChange={(e) => setConf(e.target.value)} />
        </label>
        {erro && <p className="login-erro">{erro}</p>}
        <button className="login-btn" type="submit" disabled={busy || !atual || !nova || !conf}>
          {busy ? "Salvando…" : "Salvar e continuar"}
        </button>
      </form>
    </div>
  );
}
