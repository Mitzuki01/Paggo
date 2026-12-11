import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import type { TransactionStore } from '../repositories/transactionRepository.js';
import type { UserStore } from '../repositories/userRepository.js';
import { resolveCategorySlug } from '../utils/categorize.js';
import { buildLimitAlert, currentMonthKey } from '../utils/dashboard.js';
import { parseStatement } from '../utils/statementImport.js';

/** Data real no calendário (rejeita 2026-13-99 que passava no regex e virava 500). */
const isCalendarDate = (iso: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

/** Hoje em America/Sao_Paulo como aaaa-mm-dd. */
const todaySp = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

const transactionObjectSchema = z.object({
  kind: z.enum(['receita', 'despesa']),
  /** Teto: Decimal(12,2) no banco e evita distorção dos agregados. */
  amount: z.number().positive('Informe um valor maior que zero.').max(99_999_999.99, 'Valor grande demais.'),
  date: z.string(),
  description: z.string().trim().min(1).max(200),
  /** Categoria opcional: vazia ou desconhecida, a descrição decide (categorização automática). */
  category: z.string().trim().optional(),
  method: z.enum(['pix', 'debito', 'credito', 'dinheiro', 'boleto', 'deposito']).default('pix'),
  impulse: z.boolean().default(false),
  /** Marca o lançamento como recorrente mensal (vira template que gera os próximos meses). */
  recurring: z.boolean().default(false),
  /** ID gerado pelo cliente — permite upsert estável sem reescrever a lista. */
  id: z.string().trim().min(1).max(64).optional(),
  /** Conta bancária do lançamento (multi-contas); vazio = conta principal. */
  accountId: z.string().trim().min(1).max(64).nullable().optional(),
  /** Cópia de um recorrente: id do template (evita duplicar ao reenviar a lista). */
  originId: z.string().trim().min(1).max(64).optional(),
  /** ID do extrato importado (evita reimportar a mesma linha). */
  externalId: z.string().trim().min(1).max(200).optional(),
});

/**
 * Data futura só é aceita em cópia recorrente (originId): o materializador cria
 * lançamentos do mês corrente que ainda não venceram, e rejeitá-los quebrava a
 * edição e a sincronização em lote (PUT /transactions) com 400.
 */
const transactionItemSchema = transactionObjectSchema.superRefine((v, ctx) => {
  if (!isCalendarDate(v.date)) {
    ctx.addIssue({ code: 'custom', path: ['date'], message: 'Data inválida (use aaaa-mm-dd).' });
  } else if (v.date > todaySp() && !v.originId) {
    ctx.addIssue({ code: 'custom', path: ['date'], message: 'Data inválida ou futura (use aaaa-mm-dd até hoje).' });
  }
});

const bulkSchema = z.object({ items: z.array(transactionItemSchema).max(5000) });

const userIdOf = (req: AuthenticatedRequest) => req.auth?.sub;

/**
 * POST /transactions devolve, além da transação salva, o alerta de limite da categoria
 * (>=80% atenção, >100% estourou) — é o gatilho do aviso em tempo real no Dashboard.
 */
async function limitAlertFor(users: UserStore, transactions: TransactionStore, userId: string, category: string, date: string) {
  const [user, monthTx] = await Promise.all([
    users.findById(userId),
    transactions.list(userId, date.slice(0, 7)),
  ]);
  const budget = user?.profile.categoryBudgets.find((b) => b.id === category && b.limit > 0);
  if (!budget) return null;
  const spent = monthTx
    .filter((t) => t.kind === 'despesa' && t.category === category)
    .reduce((s, t) => s + t.amount, 0);
  return buildLimitAlert({ id: budget.id, name: budget.name, limit: budget.limit }, spent);
}

export function createTransactionsRouter(transactions: TransactionStore, users: UserStore): Router {
  const router = Router();
  router.use(requireAuth);

  /** GET /accounts — contas do usuário (multi-contas MVP). */
  router.get('/accounts', async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = userIdOf(req);
      if (!userId) { res.status(401).json({ error: 'Sessão inválida.' }); return; }
      res.json({ items: await users.listAccounts(userId) });
    } catch (err) { next(err); }
  });

  /** POST /accounts {name, type} — cria uma conta adicional (poupança, carteira, PJ...). */
  router.post('/accounts', async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = userIdOf(req);
      if (!userId) { res.status(401).json({ error: 'Sessão inválida.' }); return; }
      const name = String(req.body?.name ?? '').trim();
      const type = ['checking', 'savings', 'wallet'].includes(req.body?.type) ? req.body.type : 'checking';
      if (name.length < 2 || name.length > 60) {
        res.status(400).json({ error: 'Nome da conta deve ter de 2 a 60 caracteres.' });
        return;
      }
      const account = await users.createAccount(userId, name, type);
      res.status(201).json({ item: account });
    } catch (err) { next(err); }
  });

  /** GET /transactions?month=aaaa-mm — lista (sem month: tudo, do mais recente ao mais antigo). */
  router.get('/transactions', async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = userIdOf(req);
      if (!userId) { res.status(401).json({ error: 'Sessão inválida.' }); return; }
      const month = String(req.query.month ?? '').trim();
      const validMonth = /^\d{4}-\d{2}$/.test(month) ? month : undefined;
      // Recorrência: cria as cópias do mês pedido (ou do mês corrente) antes de listar.
      await transactions.materializeRecurring(userId, validMonth ?? currentMonthKey());
      const items = await transactions.list(userId, validMonth);
      // Paginação opcional e retrocompatível: sem limit devolve tudo como antes.
      const limit = Math.min(Math.max(Number(req.query.limit) || 0, 0), 500);
      const offset = Math.max(Number(req.query.offset) || 0, 0);
      if (limit > 0) {
        res.json({ items: items.slice(offset, offset + limit), total: items.length, limit, offset });
        return;
      }
      res.json({ items, total: items.length });
    } catch (err) { next(err); }
  });

  /** GET /transactions/export?month=aaaa-mm — CSV das transações (portabilidade LGPD). */
  router.get('/transactions/export', async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = userIdOf(req);
      if (!userId) { res.status(401).json({ error: 'Sessão inválida.' }); return; }
      const month = String(req.query.month ?? '').trim();
      const validMonth = /^\d{4}-\d{2}$/.test(month) ? month : undefined;
      const items = await transactions.list(userId, validMonth);
      const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
      const rows = [
        'data,descricao,valor,tipo,categoria,metodo,impulso',
        ...items.map((t) =>
          [t.date, esc(t.description), t.amount.toFixed(2), t.kind, t.category, t.method, t.impulse ? 'sim' : 'nao'].join(','),
        ),
      ];
      res.set('Content-Type', 'text/csv; charset=utf-8');
      res.set('Content-Disposition', `attachment; filename="paggo-transacoes${validMonth ? `-${validMonth}` : ''}.csv"`);
      res.send('\uFEFF' + rows.join('\n'));
    } catch (err) { next(err); }
  });

  /**
   * PUT /transactions {items} — mescla a lista do cliente (upsert por id). Nunca apaga
   * o que não foi enviado: uma lista local velha ou vazia não pode destruir o histórico.
   */
  router.put('/transactions', async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = userIdOf(req);
      if (!userId) { res.status(401).json({ error: 'Sessão inválida.' }); return; }
      const parsed = bulkSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Lista de transações inválida.' });
        return;
      }
      const items = await transactions.upsertMany(
        userId,
        parsed.data.items.map((t) => ({ ...t, category: resolveCategorySlug(t.category, t.description, t.kind) })),
      );
      res.json({ items });
    } catch (err) { next(err); }
  });

  /**
   * POST /transactions/import {content, filename?} — extrato OFX ou CSV virando
   * transações de verdade. Tudo é processado local; nada sai do servidor.
   */
  router.post('/transactions/import', async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = userIdOf(req);
      if (!userId) { res.status(401).json({ error: 'Sessão inválida.' }); return; }
      const content = String(req.body?.content ?? '');
      const filename = String(req.body?.filename ?? '');
      if (!content || content.length > 2 * 1024 * 1024) {
        res.status(400).json({ error: 'Envie o conteúdo do extrato (OFX ou CSV, até 2 MB).' });
        return;
      }
      const parsed = parseStatement(content, filename).slice(0, 500);
      if (!parsed.length) {
        res.status(422).json({ error: 'Não encontrei transações nesse arquivo. Use OFX ou CSV com data, descrição e valor.' });
        return;
      }
      // Dedup: pula linhas já importadas (mesmo externalId) — reimportar o extrato
      // do mês ou o arquivo inteiro de novo não duplica lançamentos.
      const seen = new Set<string>();
      const fresh = parsed.filter((t) => {
        if (seen.has(t.externalId)) return false;
        seen.add(t.externalId);
        return true;
      });
      const existing = await transactions.listExternalIds(userId, [...seen]);
      const today = todaySp();
      // Extrato às vezes traz lançamentos agendados — futuros não entram no livro-caixa.
      const toCreate = fresh.filter((t) => !existing.has(t.externalId) && t.date <= today);
      const items = [];
      for (const t of toCreate) {
        items.push(
          await transactions.create(userId, {
            ...t,
            category: resolveCategorySlug('', t.description, t.kind),
            method: 'deposito',
            impulse: false,
          }),
        );
      }
      const skipped = parsed.length - items.length;
      res.status(201).json({ imported: items.length, skipped, items });
    } catch (err) { next(err); }
  });

  /** POST /transactions — cria um lançamento (sem categoria, a descrição decide) e já avalia o limite. */
  router.post('/transactions', async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = userIdOf(req);
      if (!userId) { res.status(401).json({ error: 'Sessão inválida.' }); return; }
      const parsed = transactionItemSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Transação inválida.' });
        return;
      }
      const data = parsed.data;
      const input = {
        ...data,
        category: resolveCategorySlug(data.category, data.description, data.kind),
      };
      const item = await transactions.create(userId, input);
      const limitAlert = input.kind === 'despesa'
        ? await limitAlertFor(users, transactions, userId, input.category, input.date)
        : null;
      res.status(201).json({ item, autoCategorized: !data.category, limitAlert });
    } catch (err) { next(err); }
  });

  router.put('/transactions/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = userIdOf(req);
      if (!userId) { res.status(401).json({ error: 'Sessão inválida.' }); return; }
      // Cópia recorrente: o front não reenvia originId na edição — herda do registro
      // para a data futura do lançamento continuar válida.
      const existing = await transactions.findById(userId, String(req.params.id));
      if (existing?.originId && req.body && typeof req.body === 'object' && req.body.originId === undefined) {
        req.body = { ...req.body, originId: existing.originId };
      }
      const parsed = transactionItemSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Transação inválida.' });
        return;
      }
      const data = parsed.data;
      const item = await transactions.update(userId, String(req.params.id), {
        ...data,
        category: resolveCategorySlug(data.category, data.description, data.kind),
      });
      if (!item) { res.status(404).json({ error: 'Transação não encontrada.' }); return; }
      res.json({ item });
    } catch (err) { next(err); }
  });

  router.delete('/transactions/:id', async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = userIdOf(req);
      if (!userId) { res.status(401).json({ error: 'Sessão inválida.' }); return; }
      const removed = await transactions.remove(userId, String(req.params.id));
      if (!removed) { res.status(404).json({ error: 'Transação não encontrada.' }); return; }
      res.status(204).end();
    } catch (err) { next(err); }
  });

  return router;
}
