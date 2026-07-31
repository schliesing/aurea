// E-mail transacional via Resend (API HTTP, sem dependência externa). Best-effort:
// nunca lança — um erro de e-mail não pode quebrar o webhook de pagamento.
const RESEND_API_KEY = process.env.RESEND_API_KEY ?? "";
const FROM = process.env.AUREA_EMAIL_FROM ?? "Áurea <no-reply@email.licitatech.online>";
const APP_URL = process.env.AUREA_APP_URL ?? "https://scanner.licitatech.online";

async function send(to: string, subject: string, html: string): Promise<void> {
  if (!RESEND_API_KEY || !to) return;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: FROM, to, subject, html }),
    });
    if (!r.ok) {
      const body = await r.text().catch(() => "");
      console.warn("[EMAIL] Resend falhou:", r.status, body.slice(0, 200));
    }
  } catch (e) {
    console.warn("[EMAIL] erro:", e instanceof Error ? e.message : String(e));
  }
}

/** Confirmação de assinatura ativa — enviada no checkout.session.completed. */
export async function sendAssinaturaAtiva(to: string | null | undefined, nome?: string | null): Promise<void> {
  if (!to) return;
  const ola = nome ? `Olá, ${String(nome).split(" ")[0]}! ` : "";
  const html = `
    <div style="font-family:Arial,Helvetica,sans-serif;color:#14201d;max-width:520px">
      <h2 style="color:#0f766e">${ola}Sua assinatura da Áurea está ativa</h2>
      <p>Pagamento confirmado. Você já pode usar a Áurea para analisar o rosto, simular a harmonização e emitir o laudo com a marca da sua clínica.</p>
      <p style="margin:22px 0">
        <a href="${APP_URL}" style="display:inline-block;background:#0f766e;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">Abrir a Áurea</a>
      </p>
      <p style="color:#5b6b66;font-size:13px">Entre com o e-mail e a senha que você cadastrou. Qualquer dúvida, é só responder este e-mail.</p>
    </div>`;
  await send(to, "✅ Sua assinatura da Áurea está ativa", html);
}
