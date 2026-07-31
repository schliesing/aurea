// Tela de autocadastro público (SaaS). Cria a conta do profissional (role "prof") e já
// deixa logado. A assinatura começa inativa → o fluxo segue para a tela de assinar. A senha
// nunca é guardada no cliente, só o JWT. Espelha a identidade visual do LoginScreen.

import { useState } from "react";
import { signup } from "../lib/api";

interface SignupScreenProps {
  onAuthed: () => void;
  onBackToLogin: () => void;
}

export function SignupScreen({ onAuthed, onBackToLogin }: SignupScreenProps) {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [confirma, setConfirma] = useState("");
  const [aceite, setAceite] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const senhaCurta = senha.length > 0 && senha.length < 8;
  const naoConfere = confirma.length > 0 && confirma !== senha;
  const podeEnviar = nome.trim().length >= 2 && email.trim() && senha.length >= 8 && confirma === senha && aceite;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !podeEnviar) return;
    setErro(null);
    setBusy(true);
    try {
      await signup(nome, email, senha);
      onAuthed();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "falha no cadastro");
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
            <span>Crie sua conta · análise e harmonização facial</span>
          </div>
        </div>

        <label className="login-field">
          <span>Seu nome</span>
          <input
            type="text"
            autoComplete="name"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="como você assina os laudos"
            required
            autoFocus
          />
        </label>

        <label className="login-field">
          <span>E-mail</span>
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="seu melhor e-mail"
            required
          />
        </label>

        <label className="login-field">
          <span>Senha</span>
          <input
            type="password"
            autoComplete="new-password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            placeholder="mínimo 8 caracteres"
            required
          />
          {senhaCurta && <small className="login-hint">a senha precisa ter ao menos 8 caracteres</small>}
        </label>

        <label className="login-field">
          <span>Confirme a senha</span>
          <input
            type="password"
            autoComplete="new-password"
            value={confirma}
            onChange={(e) => setConfirma(e.target.value)}
            placeholder="repita a senha"
            required
          />
          {naoConfere && <small className="login-hint erro">as senhas não conferem</small>}
        </label>

        <label className="login-check">
          <input type="checkbox" checked={aceite} onChange={(e) => setAceite(e.target.checked)} />
          <span>
            Li e aceito os termos de uso e a política de privacidade, e sou responsável pelo
            consentimento dos pacientes cujos dados eu tratar.
          </span>
        </label>

        {erro && <p className="login-erro" role="alert">{erro}</p>}

        <button className="login-btn" type="submit" disabled={busy || !podeEnviar}>
          {busy ? "Criando conta…" : "Criar conta"}
        </button>

        <p className="login-foot">
          Já tem conta?{" "}
          <button type="button" className="login-link" onClick={onBackToLogin}>
            Entrar
          </button>
        </p>
      </form>
    </div>
  );
}
