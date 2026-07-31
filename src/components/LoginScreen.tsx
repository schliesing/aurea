// Tela de login do profissional (autenticação real). SaaS: quem não tem conta pode criar uma
// (onWantSignup leva ao cadastro). A senha nunca é guardada — só o JWT da sessão.

import { useState } from "react";
import { login } from "../lib/api";

interface LoginScreenProps {
  onAuthed: () => void;
  onWantSignup: () => void;
}

export function LoginScreen({ onAuthed, onWantSignup }: LoginScreenProps) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setErro(null);
    setBusy(true);
    try {
      await login(email.trim(), senha);
      onAuthed();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "falha no login");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-wrap">
      <form className="login-card" onSubmit={submit}>
        <div className="login-brand">
          <div className="rail-logo" aria-hidden />
          <div>
            <strong>Áurea</strong>
            <span>Análise e harmonização facial · acesso do profissional</span>
          </div>
        </div>

        <label className="login-field">
          <span>E-mail ou nome</span>
          <input
            type="text"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="seu e-mail de acesso"
            required
            autoFocus
          />
        </label>

        <label className="login-field">
          <span>Senha</span>
          <input
            type="password"
            autoComplete="current-password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            placeholder="sua senha"
            required
          />
        </label>

        {erro && <p className="login-erro" role="alert">{erro}</p>}

        <button className="login-btn" type="submit" disabled={busy || !email || !senha}>
          {busy ? "Entrando…" : "Entrar"}
        </button>

        <p className="login-foot">
          Novo por aqui?{" "}
          <button type="button" className="login-link" onClick={onWantSignup}>
            Criar conta
          </button>
          <br />
          Dados de paciente protegidos: criptografia em repouso, retenção limitada e trilha de auditoria.
        </p>
      </form>
    </div>
  );
}
