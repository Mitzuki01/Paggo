import { createHash, randomInt } from 'node:crypto';
import { Router } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { toPublicUser, type UserStore } from '../repositories/userRepository.js';
import { decryptSensitive, encryptSensitive } from '../utils/lgpd.js';
import { nvoipConfigured, sendWhatsAppTemplate } from '../utils/nvoip.js';
import { devAuthTokensAllowed, env } from '../config/env.js';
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

/**
 * Número cadastrado mas ainda não confirmado (em memória, por processo — mesmo
 * trade-off do rate limit). Lembretes só saem para número CONFIRMADO:
 * um dígito errado não pode receber os dados de outra pessoa (LGPD).
 */
interface PendingPhone {
  digits: string;
  codeHash: string;
  expiresAt: number;
  attempts: number;
}
const pendingPhones = new Map<string, PendingPhone>();
const CODE_TTL_MS = 10 * 60 * 1000;
const CODE_MAX_ATTEMPTS = 5;
const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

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
        pendingPhones.delete(userId);
        const updated = await store.findById(userId);
        res.json({ user: updated ? toPublicUser(updated) : null });
        return;
      }

      const digits = normalizePhone(trimmed);
      if (!digits) {
        res.status(400).json({ error: 'Telefone inválido. Use DDD + número, ex.: (11) 99999-8888.' });
        return;
      }

      // O número só passa a valer depois do código confirmado (POST /profile/phone/verify).
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
      pendingPhones.set(userId, {
        digits,
        codeHash: sha256(code),
        expiresAt: Date.now() + CODE_TTL_MS,
        attempts: 0,
      });

      const templateId = env.nvoipTemplateVerifyId || env.nvoipTemplateBillId;
      if (!nvoipConfigured() || !templateId) {
        // Dev/teste sem Nvoip (ou sem template): o código volta no corpo para o
        // fluxo continuar; em produção não faz sentido cadastrar sem conseguir enviar.
        if (devAuthTokensAllowed()) {
          const updated = await store.findById(userId);
          res.json({ user: updated ? toPublicUser(updated) : null, pendingVerification: true, devCode: code });
          return;
        }
        pendingPhones.delete(userId);
        res.status(503).json({ error: nvoipConfigured() ? 'Template de WhatsApp não configurado no servidor.' : NO_NVOIP });
        return;
      }

      const user = await store.findById(userId);
      if (!user) {
        pendingPhones.delete(userId);
        res.status(404).json({ error: 'Usuário não encontrado.' });
        return;
      }
      try {
        await sendWhatsAppTemplate({
          to: digits,
          templateId,
          bodyVariables: [firstName(user.name), `Seu código de confirmação do Paggo: ${code} (vale por 10 min)`],
        });
      } catch (err) {
        pendingPhones.delete(userId);
        console.error('[reminders] falha ao enviar código:', err instanceof Error ? err.message : err);
        res.status(502).json({ error: 'Não consegui enviar o código no WhatsApp. Tente de novo em instantes.' });
        return;
      }
      res.json({ user: toPublicUser(user), pendingVerification: true });
    } catch (err) { next(err); }
  });

  /**
   * POST /profile/phone/verify — { code: "123456" } confirma o número: só aí o
   * telefone é gravado (criptografado) e os lembretes passam a poder sair.
   */
  router.post('/profile/phone/verify', async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = userIdOf(req);
      if (!userId) { res.status(401).json({ error: 'Sessão inválida.' }); return; }

      const pending = pendingPhones.get(userId);
      if (!pending) {
        res.status(400).json({ error: 'Cadastre seu WhatsApp primeiro — aí enviamos o código.' });
        return;
      }
      if (pending.expiresAt < Date.now()) {
        pendingPhones.delete(userId);
        res.status(400).json({ error: 'O código venceu. Salve o número de novo para receber outro.' });
        return;
      }
      pending.attempts += 1;
      if (pending.attempts > CODE_MAX_ATTEMPTS) {
        pendingPhones.delete(userId);
        res.status(429).json({ error: 'Muitas tentativas. Salve o número de novo para receber outro código.' });
        return;
      }
      const code = String(req.body?.code ?? '').trim();
      if (sha256(code) !== pending.codeHash) {
        res.status(400).json({ error: 'Código incorreto. Confira a mensagem no WhatsApp.' });
        return;
      }

      pendingPhones.delete(userId);
      const saved = await store.savePhone(userId, encryptSensitive(pending.digits));
      if (!saved) { res.status(404).json({ error: 'Usuário não encontrado.' }); return; }
      const updated = await store.findById(userId);
      res.json({ user: updated ? toPublicUser(updated) : null, verified: true });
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
      if (!user.phoneEncrypted) {
        const pending = pendingPhones.has(userId);
        res.status(400).json({
          error: pending ? 'Confirme seu número com o código que enviamos no WhatsApp.' : NO_PHONE,
          code: pending ? 'phone_pending' : 'no_phone',
        });
        return;
      }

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
