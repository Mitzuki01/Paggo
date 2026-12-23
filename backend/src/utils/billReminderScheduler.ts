import { env } from '../config/env.js';
import type { UserStore } from '../repositories/userRepository.js';
import type { StoredUserRecord } from '../types/domain.js';
import { decryptSensitive } from './lgpd.js';
import { hasMailer, sendMail } from './mailer.js';
import { nvoipConfigured, sendWhatsAppTemplate } from './nvoip.js';
import { billReminderText, firstName, saoPauloTodayKey } from './reminders.js';

/**
 * Lembrete diário de boletos, por WhatsApp e por e-mail.
 *
 * A cada 30 min verifica os usuários que completaram o onboarding: se há boleto
 * vencido/vencendo (mesma regra do sino) e o lembrete de hoje ainda não foi
 * enviado (dedup por "aaaa-mm-dd" em São Paulo), manda e marca o dia.
 * Falha no envio NÃO marca o dia — a próxima passada tenta de novo.
 *
 * Canal por usuário: WhatsApp quando tem telefone cadastrado e a Nvoip está
 * configurada; e-mail nos demais casos (todo cadastro tem e-mail).
 */

const TICK_MS = 30 * 60 * 1000;
/** Espera antes da primeira verificação para não disputar com a subida da API. */
const FIRST_TICK_MS = 60 * 1000;

type ReminderSender = (user: StoredUserRecord, text: string) => Promise<void>;
export interface BillReminderSenders {
  whatsapp?: ReminderSender;
  email?: ReminderSender;
}

/** E-mail do lembrete: mesmo texto do WhatsApp + saudação e link do app. */
async function sendBillReminderMail(user: StoredUserRecord, text: string): Promise<void> {
  const sent = await sendMail(
    user.email,
    'Paggo — seus boletos pedem atenção',
    `Olá, ${firstName(user.name)}!\n\n${text}\n\nAbra o Paggo: ${env.appUrl}`,
  );
  if (!sent) throw new Error('SMTP não configurado.');
}

/** Canais reais conforme a configuração do ambiente (Nvoip / SMTP). */
function defaultSenders(): BillReminderSenders {
  return {
    whatsapp:
      nvoipConfigured() && env.nvoipTemplateBillId
        ? (user, text) =>
            sendWhatsAppTemplate({
              // Usuário com telefone cadastrado sempre tem o campo preenchido.
              to: decryptSensitive(user.phoneEncrypted!),
              templateId: env.nvoipTemplateBillId,
              bodyVariables: [firstName(user.name), text],
            })
        : undefined,
    email: hasMailer() ? sendBillReminderMail : undefined,
  };
}

export async function runBillReminderTick(
  store: UserStore,
  senders: BillReminderSenders = defaultSenders(),
): Promise<{ sent: number; skipped: number }> {
  if (!senders.whatsapp && !senders.email) return { sent: 0, skipped: 0 };

  const todayKey = saoPauloTodayKey();
  const candidates = await store.listUsersForBillReminders();
  let sent = 0;
  let skipped = 0;

  for (const user of candidates) {
    try {
      if (user.billReminderSentOn === todayKey) { skipped++; continue; }
      const text = billReminderText(user);
      if (!text) { skipped++; continue; }

      // Prefere WhatsApp (imediato, no celular); e-mail cobre quem não cadastrou telefone.
      const send = user.phoneEncrypted && senders.whatsapp ? senders.whatsapp : senders.email;
      if (!send) { skipped++; continue; }

      await send(user, text);
      await store.markBillReminderSent(user.id, todayKey);
      sent++;
    } catch (err) {
      // Um usuário com problema não pode derrubar o lote inteiro.
      console.error(`[reminders] falha no lembrete do usuário ${user.id}:`, err instanceof Error ? err.message : err);
    }
  }
  return { sent, skipped };
}

export function startBillReminderScheduler(store: UserStore): () => void {
  if (!nvoipConfigured() && !hasMailer()) {
    console.log('[reminders] Nem Nvoip nem SMTP configurados — lembretes diários desligados.');
    return () => undefined;
  }
  const timer = setInterval(() => {
    void runBillReminderTick(store).catch((err) =>
      console.error('[reminders] tick falhou:', err instanceof Error ? err.message : err),
    );
  }, TICK_MS);
  timer.unref();
  const first = setTimeout(() => {
    void runBillReminderTick(store).catch((err) =>
      console.error('[reminders] tick inicial falhou:', err instanceof Error ? err.message : err),
    );
  }, FIRST_TICK_MS);
  first.unref();
  return () => {
    clearInterval(timer);
    clearTimeout(first);
  };
}
