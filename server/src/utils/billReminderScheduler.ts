import { env } from '../config/env.js';
import type { UserStore } from '../repositories/userRepository.js';
import { decryptSensitive } from './lgpd.js';
import { nvoipConfigured, sendWhatsAppTemplate } from './nvoip.js';
import { billReminderText, firstName, saoPauloTodayKey } from './reminders.js';

/**
 * Lembrete diário de boletos por WhatsApp.
 *
 * A cada 30 min verifica os usuários com telefone cadastrado: se há boleto
 * vencido/vencendo (mesma regra do sino) e o lembrete de hoje ainda não foi
 * enviado (dedup por "aaaa-mm-dd" em São Paulo), manda o template e marca o dia.
 * Falha no envio NÃO marca o dia — a próxima passada tenta de novo.
 */

const TICK_MS = 30 * 60 * 1000;
/** Espera antes da primeira verificação para não disputar com a subida da API. */
const FIRST_TICK_MS = 60 * 1000;

export async function runBillReminderTick(store: UserStore): Promise<{ sent: number; skipped: number }> {
  if (!nvoipConfigured()) return { sent: 0, skipped: 0 };

  const todayKey = saoPauloTodayKey();
  const candidates = await store.listUsersWithPhone();
  let sent = 0;
  let skipped = 0;

  for (const user of candidates) {
    try {
      if (user.billReminderSentOn === todayKey) { skipped++; continue; }
      const text = billReminderText(user);
      if (!text || !user.phoneEncrypted || !env.nvoipTemplateBillId) { skipped++; continue; }

      await sendWhatsAppTemplate({
        to: decryptSensitive(user.phoneEncrypted),
        templateId: env.nvoipTemplateBillId,
        bodyVariables: [firstName(user.name), text],
      });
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
  if (!nvoipConfigured()) {
    console.log('[reminders] Nvoip não configurado — lembretes diários de WhatsApp desligados.');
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
