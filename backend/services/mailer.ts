import { getConfig } from '../config/env.js';

export interface Mailer {
  send(to: string, subject: string, text: string): Promise<void>;
}

let override: Mailer | null = null;
export function setMailerForTests(m: Mailer | null): void {
  override = m;
}

/** Envio via Amazon SES (opcional). Requer MAIL_FROM verificado no SES e permissão ses:SendEmail. */
class SesMailer implements Mailer {
  async send(to: string, subject: string, text: string): Promise<void> {
    const { SESv2Client, SendEmailCommand } = await import('@aws-sdk/client-sesv2');
    const cfg = getConfig();
    const client = new SESv2Client({ region: cfg.region, credentials: cfg.credentials });
    await client.send(
      new SendEmailCommand({
        FromEmailAddress: cfg.mailFrom,
        Destination: { ToAddresses: [to] },
        Content: { Simple: { Subject: { Data: subject, Charset: 'UTF-8' }, Body: { Text: { Data: text, Charset: 'UTF-8' } } } }
      })
    );
  }
}

class LogMailer implements Mailer {
  async send(to: string, subject: string, text: string): Promise<void> {
    if (getConfig().isProduction) {
      console.warn('[mail] MAIL_FROM não configurado: e-mail de recuperação NÃO foi enviado.');
      return;
    }
    console.info(`[mail:dev] Para: ${to}\nAssunto: ${subject}\n${text}`);
  }
}

export function getMailer(): Mailer {
  if (override) return override;
  return getConfig().mailFrom ? new SesMailer() : new LogMailer();
}
