import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import type { StoredTransaction, TransactionStore } from '../repositories/transactionRepository.js';
import type { UserStore } from '../repositories/userRepository.js';
import type { StoredUserRecord } from '../types/domain.js';
import { chat, generatePlan, type AiContext } from '../utils/ai.js';
import { billStatus, currentMonthKey } from '../utils/dashboard.js';
import { getCurrencyQuotes, getSubscriptionPrices } from '../utils/firecrawl.js';

const userIdOf = (req: AuthenticatedRequest) => req.auth?.sub;

const chatSchema = z.object({
  message: z.string().trim().min(1, 'Escreva uma pergunta.').max(500),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().max(1000) }))
    .max(12)
    .default([]),
});

/**
 * Contexto anonimizado para a IA (LGPD): só números e nomes de categorias —
 * sem títulos de metas, descrições de transações, nome, e-mail, CPF ou IDs.
 * O `spent` é o gasto real do mês calculado das transações (o do perfil vem zerado).
 */
/** Quanto guardar por mês até o prazo ("aaaa-mm"): mesma conta da tela de Metas. Sem prazo = 0. */
function goalPerMonth(goal: number, saved: number, deadline: string | undefined, today: Date): number {
  const left = Math.max(0, goal - saved);
  if (!deadline || left === 0) return 0;
  const [y, m] = deadline.split('-').map(Number);
  if (!y || !m) return 0;
  const monthsLeft = (y - today.getFullYear()) * 12 + (m - 1 - today.getMonth());
  return Math.ceil(left / Math.max(1, monthsLeft));
}

function aiContext(user: StoredUserRecord, monthTx: StoredTransaction[]): AiContext {
  const profile = user.profile;
  const spent = new Map<string, number>();
  let income = 0;
  let expense = 0;
  for (const t of monthTx) {
    if (t.kind === 'receita') income += t.amount;
    else {
      expense += t.amount;
      // Depósito no cofrinho não é gasto da categoria (mesma regra do front em financeSummary.ts)
      if (t.category === 'outros' && t.description.startsWith('Cofrinho: ')) continue;
      spent.set(t.category, (spent.get(t.category) ?? 0) + t.amount);
    }
  }

  const today = new Date();
  const daysLeftInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate() - today.getDate();
  const catName = new Map(profile.categoryBudgets.map((b) => [b.id, b.name]));
  const topExpenses = monthTx
    .filter((t) => t.kind === 'despesa')
    .map((t) => ({ category: catName.get(t.category) ?? t.category, amount: t.amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3);
  const overdueBills = profile.fixedBills
    .map((b) => ({ name: b.title, amount: b.value, status: billStatus(b.dueDay, today).code }))
    .filter((b): b is { name: string; amount: number; status: 'overdue' | 'today' } => b.status !== 'pending');

  return {
    plan: user.plan,
    monthlyIncome: profile.salary + profile.extraIncome,
    fixedBillsTotal: profile.fixedBills.reduce((s, b) => s + b.value, 0),
    subscriptionsTotal: profile.subscriptions.reduce((s, b) => s + b.price, 0),
    categories: profile.categoryBudgets.map((b) => ({
      category: b.name,
      monthlyLimit: b.limit,
      spent: spent.get(b.id) ?? 0,
    })),
    piggyBanks: profile.piggyBanks.map((pb) => ({
      id: pb.id,
      goalAmount: pb.goalAmount,
      savedAmount: pb.savedAmount,
      progressPct: pb.goalAmount > 0 ? Math.min(100, Math.round((pb.savedAmount / pb.goalAmount) * 100)) : 0,
      perMonth: goalPerMonth(pb.goalAmount, pb.savedAmount, pb.deadline, today),
    })),
    month: { income, expense, balance: income - expense },
    daysLeftInMonth,
    topExpenses,
    overdueBills,
    subscriptions: profile.subscriptions.map((s) => ({ name: s.name, price: s.price, service: s.service })),
  };
}

/** Cotas do plano grátis (Slide 8): 1 plano de IA e 10 perguntas ao assistente por mês. */
const FREE_PLANS_PER_MONTH = 1;
const FREE_CHATS_PER_MONTH = 10;

/** Uso de IA por pessoa e mês (memória do processo — suficiente para a demo; persistir em Redis/SQL na escala). */
const aiUsage = new Map<string, { plans: number; chats: number }>();

function consumeAiQuota(userId: string, plan: 'free' | 'premium', kind: 'plan' | 'chat'): string | null {
  if (plan === 'premium') return null;
  const key = `${userId}:${currentMonthKey()}`;
  const usage = aiUsage.get(key) ?? { plans: 0, chats: 0 };
  if (kind === 'plan') {
    if (usage.plans >= FREE_PLANS_PER_MONTH) {
      return `No plano grátis é ${FREE_PLANS_PER_MONTH} plano por mês. O Premium libera planos ilimitados.`;
    }
    usage.plans += 1;
  } else {
    if (usage.chats >= FREE_CHATS_PER_MONTH) {
      return `No plano grátis são ${FREE_CHATS_PER_MONTH} perguntas por mês. O Premium libera o assistente sem limite.`;
    }
    usage.chats += 1;
  }
  aiUsage.set(key, usage);
  return null;
}

/** Apenas para os testes: zera os contadores entre cenários. */
export function resetAiUsage() {
  aiUsage.clear();
}

export function createAiRouter(users: UserStore, transactions: TransactionStore): Router {
  const router = Router();
  router.use(requireAuth);

  /** POST /ai/plan — "Gerar meu Plano com IA": 3 ações práticas com valores e prazos. */
  router.post('/ai/plan', async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = userIdOf(req);
      if (!userId) { res.status(401).json({ error: 'Sessão inválida.' }); return; }
      const [user, monthTx] = await Promise.all([
        users.findById(userId),
        transactions.list(userId, currentMonthKey()),
      ]);
      if (!user) { res.status(404).json({ error: 'Usuário não encontrado.' }); return; }
      // Conta demo é compartilhada (banca): isenta da cota para nunca "bloquear" no meio da apresentação.
      const blocked = req.auth?.isDemo ? null : consumeAiQuota(userId, user.plan, 'plan');
      if (blocked) { res.status(403).json({ error: blocked, upgrade: true }); return; }
      const result = await generatePlan(aiContext(user, monthTx));
      res.json(result);
    } catch (err) { next(err); }
  });

  /** POST /assistant/chat — pergunta em linguagem natural, resposta curta e sem jargões. */
  router.post('/assistant/chat', async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = userIdOf(req);
      if (!userId) { res.status(401).json({ error: 'Sessão inválida.' }); return; }
      const parsed = chatSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Pergunta inválida.' });
        return;
      }
      const [user, monthTx] = await Promise.all([
        users.findById(userId),
        transactions.list(userId, currentMonthKey()),
      ]);
      if (!user) { res.status(404).json({ error: 'Usuário não encontrado.' }); return; }
      const blocked = req.auth?.isDemo ? null : consumeAiQuota(userId, user.plan, 'chat');
      if (blocked) { res.status(403).json({ error: blocked, upgrade: true }); return; }

      const ctx = aiContext(user, monthTx);
      // Dados de mercado (Firecrawl, cache 30min): deixam o assistente responder
      // "como está o dólar?" e "a Netflix subiu?" com números de verdade.
      try {
        const [quotes, subPrices] = await Promise.all([getCurrencyQuotes(), getSubscriptionPrices()]);
        const usd = quotes.quotes.find((q) => q.code === 'USD');
        if (usd) ctx.market = { usd: usd.price, usdChangePct: usd.changePct };
        ctx.subscriptions = ctx.subscriptions?.map((s) => {
          const key = s.service === 'amazon' ? 'prime' : s.service;
          const svc = subPrices.services.find((p) => p.service === key);
          const match = svc?.plans.find((p) =>
            p.name.split(' ').some((w) => w.length >= 4 && s.name.toLowerCase().includes(w.toLowerCase())),
          );
          return match ? { ...s, sitePrice: match.price } : s;
        });
      } catch {
        /* mercado fora do ar não impede a resposta */
      }

      const result = await chat(parsed.data.message, ctx, parsed.data.history);
      res.json(result);
    } catch (err) { next(err); }
  });

  return router;
}
