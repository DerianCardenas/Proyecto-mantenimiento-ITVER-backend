// ============================================================
// Mail Service - Envío de correos transaccionales
// Soporta Brevo (BREVO_API_KEY, gratis 300/día) y Resend (RESEND_API_KEY).
// En desarrollo sin API key configurada, imprime el enlace en consola.
// ============================================================

export interface PasswordResetMailInput {
  toEmail: string;
  toName: string;
  resetUrl: string;
  expiresMinutes: number;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildResetHtml(input: PasswordResetMailInput): string {
  const safeName = escapeHtml(input.toName || 'Usuario');
  const safeUrl = escapeHtml(input.resetUrl);
  return `
    <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#111827">
      <h2 style="margin:0 0 12px;color:#0f766e">SGM-ITVER · Recuperación de contraseña</h2>
      <p>Hola <strong>${safeName}</strong>,</p>
      <p>Recibimos una solicitud para restablecer la contraseña de tu cuenta en el Sistema de Gestión de Mantenimiento del ITVER.</p>
      <p style="margin:24px 0">
        <a href="${safeUrl}" style="display:inline-block;padding:12px 22px;background:#0f766e;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600">
          Restablecer contraseña
        </a>
      </p>
      <p style="font-size:13px;color:#4b5563">Si el botón no funciona, copia y pega este enlace en tu navegador:</p>
      <p style="font-size:12px;word-break:break-all;color:#374151">${safeUrl}</p>
      <p style="font-size:13px;color:#6b7280;margin-top:20px">
        Este enlace expirará en ${input.expiresMinutes} minutos. Si no solicitaste este cambio, puedes ignorar este correo.
      </p>
    </div>
  `.trim();
}

function buildResetText(input: PasswordResetMailInput): string {
  return [
    `Hola ${input.toName || 'Usuario'},`,
    '',
    'Recibimos una solicitud para restablecer la contraseña de tu cuenta en SGM-ITVER.',
    `Abre el siguiente enlace para crear una nueva contraseña (válido por ${input.expiresMinutes} minutos):`,
    input.resetUrl,
    '',
    'Si no solicitaste este cambio, ignora este correo.',
  ].join('\n');
}

export async function sendPasswordResetEmail(input: PasswordResetMailInput): Promise<void> {
  const brevoKey = process.env.BREVO_API_KEY?.trim();
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = process.env.MAIL_FROM_EMAIL?.trim() || 'no-reply@sgm-itver.local';
  const fromName = process.env.MAIL_FROM_NAME?.trim() || 'SGM-ITVER Mantenimiento';
  const subject = 'Recupera tu contraseña · SGM-ITVER';
  const htmlContent = buildResetHtml(input);
  const textContent = buildResetText(input);

  if (brevoKey) {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': brevoKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: { name: fromName, email: fromEmail },
        to: [{ email: input.toEmail, name: input.toName || input.toEmail }],
        subject,
        htmlContent,
        textContent,
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`Brevo error (${response.status}): ${detail.slice(0, 200)}`);
    }
    return;
  }

  if (resendKey) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from: `${fromName} <${fromEmail}>`,
        to: [input.toEmail],
        subject,
        html: htmlContent,
        text: textContent,
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`Resend error (${response.status}): ${detail.slice(0, 200)}`);
    }
    return;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('MAIL_NOT_CONFIGURED');
  }

  console.log(`[MAIL][DEV] Enlace de recuperación para ${input.toEmail}: ${input.resetUrl}`);
}
