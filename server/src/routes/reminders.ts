import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { toPublicUser, type UserStore } from '../repositories/userRepository.js';
import { decryptSensitive, encryptSensitive } from '../utils/lgpd.js';
import { nvoipConfigured, sendWhatsAppTemplate } from '../utils/nvoip.js';
import { env } from '../config/env.js';
import {
  billReminderText,
  firstName,
  normalizePhone,
  savingReminderText,
} from '../utils/reminders.js';
import type { StoredUserRecord } from '../types/domain.js';

/**
 * Lembretes por WhatsApp (Nvoip) + telefone do perfil.
 * - PUT /profile/phone — cadastra/limpa o número (criptografado, AES-256-GCM).
 * - POST /reminders/whatsapp — envia template aprovado na hora ({type:'bill'|'saving'}).
 * O envio diário automático de boletos fica no agendador (utils/billReminderScheduler.ts).
 */

/** Intervalo mínimo entre envios manuais por usuário — cada mensagem tem custo na Nvoip. */
const MANUAL_COOLDOWN_MS = 60_000;
const lastManualSend = new Map<string, number>();

const userIdOf = (req: AuthenticatedRequest) => req.auth?.sub;

const NO_NVOIP = 'Lembretes por WhatsApp não estão configurados no servidor.';
const NO_PHONE = 'Cadastre seu WhatsApp no perfil para receber lembretes.';

async function sendReminder(user: StoredUserRecord, templateId: string, text: string): Promise<void> {
  if (!user.phoneEncrypted) throw new Error(NO_PHONE);
  await sendWhatsAppTemplate({
    to: decryptSensitive(user.phoneEncrypted),
    templateId,
    bodyVariables: [firstName(user.name), text],
  });
}

export function createRemindersRouter(store: UserStore): Router {
  const router = Router();
  router.use(requireAuth);

  /**
   * PUT /profile/phone — { phone: "(11) 99999-8888" } grava criptografado;
   * { phone: "" } remove o número e desliga os lembretes.
   */
  router.put('/profile/phone', async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = userIdOf(req);
      if (!userId) { res.status(401).json({ error: 'Sessão inválida.' }); return; }

      const raw = typeof req.body?.phone === 'string' ? req.body.phone : '';
      const trimmed = raw.trim();

      if (!trimmed) {
        await store.savePhone(userId, null);
        const updated = await store.findById(userId);
        res.json({ user: updated ? toPublicUser(updated) : null });
        return;
      }

      const digits = normalizePhone(trimmed);
      if (!digits) {
        res.status(400).json({ error: 'Telefone inválido. Use DDD + número, ex.: (11) 99999-8888.' });
        return;
      }
      const saved = await store.savePhone(userId, encryptSensitive(digits));
      if (!saved) { res.status(404).json({ error: 'Usuário não encontrado.' }); return; }
      const updated = await store.findById(userId);
      res.json({ user: updated ? toPublicUser(updated) : null });
    } catch (err) { next(err); }
  });

  /**
   * POST /reminders/whatsapp — { type: 'bill' | 'saving' }.
   * 'bill' = resumo dos boletos pedindo atenção; 'saving' = progresso da meta em foco
   * (o que o botão "Criar lembrete" do insight do Dashboard dispara).
   */
  router.post('/reminders/whatsapp', async (req: AuthenticatedRequest, res) => {
    try {
      const userId = userIdOf(req);
      if (!userId) { res.status(401).json({ error: 'Sessão inválida.' }); return; }
      if (!nvoipConfigured()) { res.status(503).json({ error: NO_NVOIP }); return; }

      const user = await store.findById(userId);
      if (!user) { res.status(404).json({ error: 'Usuário não encontrado.' }); return; }
      if (!user.phoneEncrypted) { res.status(400).json({ error: NO_PHONE, code: 'no_phone' }); return; }

      const type = req.body?.type;
      const text = type === 'saving' ? savingReminderText(user) : type === 'bill' ? billReminderText(user) : null;
      if (!text) {
        res.status(400).json({
          error:
            type === 'saving'
              ? 'Nenhuma meta em andamento para lembrar.'
              : type === 'bill'
                ? 'Nenhum boleto pedindo atenção neste mês.'
                : 'Tipo de lembrete inválido (use "bill" ou "saving").',
        });
        return;
      }

      const now = Date.now();
      const last = lastManualSend.get(userId) ?? 0;
      if (now - last < MANUAL_COOLDOWN_MS) {
        res.status(429).json({ error: 'Aguarde um minuto para enviar outro lembrete.' });
        return;
      }

      const templateId = type === 'saving' ? env.nvoipTemplateSavingId : env.nvoipTemplateBillId;
      if (!templateId) { res.status(503).json({ error: 'Template de WhatsApp não configurado no servidor.' }); return; }
      await sendReminder(user, templateId, text);
      lastManualSend.set(userId, now);
      res.json({ sent: true });
    } catch (err) {
      if (err instanceof Error && err.message === NO_PHONE) {
        res.status(400).json({ error: NO_PHONE, code: 'no_phone' });
        return;
      }
      console.error('[reminders] falha ao enviar WhatsApp:', err instanceof Error ? err.message : err);
      res.status(502).json({ error: 'Não consegui enviar o lembrete agora. Tente de novo em instantes.' });
    }
  });

  return router;
}
