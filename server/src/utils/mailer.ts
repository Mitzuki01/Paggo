import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

/**
 * E-mail transacional (verificação de conta e reset de senha).
 * Com SMTP_URL configurado envia de verdade; sem SMTP (dev/teste) os tickets
 * continuam voltando no corpo da resposta — produção exige SMTP no env.ts.
 */
const transporter = env.smtpUrl ? nodemailer.createTransport(env.smtpUrl) : null;

export const hasMailer = () => transporter !== null;

export async function sendMail(to: string, subject: string, text: string): Promise<boolean> {
  if (!transporter) {
    console.warn(`[mail] SMTP não configurado — e-mail para ${to} não foi enviado (${subject}).`);
    return false;
  }
  await transporter.sendMail({ from: env.mailFrom, to, subject, text });
  return true;
}

/** Link de confirmação de e-mail — o front interpreta ?verify=TOKEN. */
export const verifyEmailLink = (token: string) => `${env.appUrl}/?verify=${token}`;

/** Link de redefinição de senha — o front interpreta ?reset=TOKEN. */
export const resetPasswordLink = (token: string) => `${env.appUrl}/?reset=${token}`;
