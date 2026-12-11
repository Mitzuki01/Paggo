import { Prisma, PrismaClient } from '@prisma/client';
import { CATEGORY_NAMES, resolveCategorySlug, type TransactionKindApi } from '../utils/categorize.js';

/**
 * Transação no formato da API (o mesmo do front: src/types/transactions.ts).
 * `category` é o slug ('alimentacao', 'transporte'…), não o id do banco.
 */
export interface StoredTransaction {
  id: string;
  kind: TransactionKindApi;
  /** Valor sempre positivo, em reais. O sinal vem de `kind`. */
  amount: number;
  /** Data no formato aaaa-mm-dd. */
  date: string;
  description: string;
  category: string;
  method: 'pix' | 'debito' | 'credito' | 'dinheiro' | 'boleto' | 'deposito';
  impulse: boolean;
  /** Template mensal que gera cópias nos meses seguintes. */
  recurring: boolean;
  /** Id do template que gerou este lançamento (só nas cópias). */
  originId?: string;
  /** ID externo do extrato (import) — deduplica reimportações. */
  externalId?: string;
}

export type TransactionInput = Omit<StoredTransaction, 'id' | 'originId' | 'recurring'> & {
  recurring?: boolean;
  /** Template recorrente de origem (só nas cópias) — preservado no envio da lista inteira. */
  originId?: string;
  accountId?: string | null;
  /** ID externo do extrato (import) — usado para deduplicar reimportações. */
  externalId?: string;
};

export interface TransactionStore {
  list(userId: string, month?: string): Promise<StoredTransaction[]>;
  /** Busca uma transação do usuário (edição precisa saber se é cópia recorrente). */
  findById(userId: string, id: string): Promise<StoredTransaction | null>;
  /** Gera os lançamentos do mês para cada template recorrente (idempotente via originId). */
  materializeRecurring(userId: string, month: string): Promise<void>;
  /** externalIds do usuário já gravados (dedup de import). */
  listExternalIds(userId: string, ids: string[]): Promise<Set<string>>;
  /** Mescla a lista enviada (upsert por id) — nunca apaga o que o cliente não mandou. */
  upsertMany(userId: string, items: Array<TransactionInput & { id?: string }>): Promise<StoredTransaction[]>;
  create(userId: string, input: TransactionInput & { id?: string }): Promise<StoredTransaction>;
  update(userId: string, id: string, input: TransactionInput): Promise<StoredTransaction | null>;
  remove(userId: string, id: string): Promise<boolean>;
}

const DEFAULT_COLORS: Record<string, string> = {
  alimentacao: '#f97316', transporte: '#eab308', casa: '#ef4444', saude: '#ec4899',
  lazer: '#8b5cf6', educacao: '#3b82f6', despesasPessoais: '#d946ef', assinaturas: '#e11d48',
  outros: '#0f766e', salario: '#10b981', extra: '#14b8a6', outrasEntradas: '#0ea5e9',
};

/**
 * Datas são gravadas ao meio-dia UTC para a leitura por toISOString().slice(0,10)
 * devolver sempre o mesmo dia, em qualquer fuso do servidor.
 */
const toDbDate = (iso: string) => new Date(`${iso}T12:00:00.000Z`);
const toApiDate = (date: Date) => date.toISOString().slice(0, 10);

type PrismaTransactionRow = Prisma.TransactionGetPayload<{ include: { category: true } }>;

function mapRow(row: PrismaTransactionRow): StoredTransaction {
  return {
    id: row.id,
    kind: row.kind,
    amount: Number(row.amount),
    date: toApiDate(row.date),
    description: row.description,
    category: row.category?.slug ?? 'outros',
    method: row.method,
    impulse: row.impulse,
    recurring: row.recurring,
    originId: row.originId ?? undefined,
    externalId: row.externalId ?? undefined,
  };
}

export class PrismaTransactionStore implements TransactionStore {
  constructor(private readonly prisma: PrismaClient) {}

  /** Garante uma linha em Category para o slug (limite 0 quando criada pelo lançamento). */
  private async categoryId(userId: string, slug: string): Promise<string | null> {
    if (!CATEGORY_NAMES[slug]) return null;
    const cat = await this.prisma.category.upsert({
      where: { userId_slug: { userId, slug } },
      update: {},
      create: {
        userId,
        slug,
        name: CATEGORY_NAMES[slug],
        monthlyLimit: 0,
        color: DEFAULT_COLORS[slug] ?? '#7c3aed',
        background: `${DEFAULT_COLORS[slug] ?? '#7c3aed'}22`,
      },
    });
    return cat.id;
  }

  private async primaryAccountId(userId: string): Promise<string | null> {
    const account = await this.prisma.account.findFirst({ where: { userId } });
    return account?.id ?? null;
  }

  async list(userId: string, month?: string): Promise<StoredTransaction[]> {
    const where: Prisma.TransactionWhereInput = { userId };
    if (month) {
      const [y, m] = month.split('-').map(Number);
      where.date = { gte: new Date(Date.UTC(y, m - 1, 1)), lt: new Date(Date.UTC(y, m, 1)) };
    }
    const rows = await this.prisma.transaction.findMany({
      where,
      include: { category: true },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map(mapRow);
  }

  async findById(userId: string, id: string): Promise<StoredTransaction | null> {
    const row = await this.prisma.transaction.findFirst({ where: { id, userId }, include: { category: true } });
    return row ? mapRow(row) : null;
  }

  async materializeRecurring(userId: string, month: string): Promise<void> {
    const [y, m] = month.split('-').map(Number);
    const end = new Date(Date.UTC(y, m, 1));
    const templates = await this.prisma.transaction.findMany({
      where: { userId, recurring: true, date: { lt: end } },
    });
    if (!templates.length) return;
    // Todas as cópias já geradas desses templates — qualquer mês faltante é preenchido,
    // não só o consultado: abrir dezembro cobre outubro e novembro pulados.
    const copies = await this.prisma.transaction.findMany({
      where: { userId, originId: { in: templates.map((t) => t.id) } },
      select: { originId: true, date: true },
    });
    const done = new Set(copies.map((c) => `${c.originId}|${c.date.toISOString().slice(0, 7)}`));
    const creates = [];
    for (const t of templates) {
      // Meses entre o mês seguinte ao do template e o mês alvo (inclusive).
      const tDate = new Date(t.date);
      let cy = tDate.getUTCFullYear();
      let cm = tDate.getUTCMonth() + 1; // próximo mês
      if (cm === 12) { cm = 0; cy += 1; }
      while (cy < y || (cy === y && cm <= m - 1)) {
        const key = `${t.id}|${cy}-${String(cm + 1).padStart(2, '0')}`;
        if (!done.has(key)) {
          const lastDay = new Date(Date.UTC(cy, cm + 1, 0)).getUTCDate();
          const day = Math.min(tDate.getUTCDate(), lastDay);
          creates.push({
            userId,
            accountId: t.accountId,
            categoryId: t.categoryId,
            kind: t.kind,
            amount: t.amount,
            date: new Date(Date.UTC(cy, cm, day, 12)),
            description: t.description,
            method: t.method,
            impulse: t.impulse,
            recurring: false,
            originId: t.id,
          });
        }
        cm += 1;
        if (cm === 12) { cm = 0; cy += 1; }
      }
    }
    if (creates.length) await this.prisma.transaction.createMany({ data: creates });
  }

  async upsertMany(userId: string, items: Array<TransactionInput & { id?: string }>): Promise<StoredTransaction[]> {
    const accountId = await this.primaryAccountId(userId);
    const slugs = [...new Set(items.map((t) => t.category))];
    const ids = new Map<string, string | null>();
    for (const slug of slugs) ids.set(slug, await this.categoryId(userId, slug));

    const sent = items.map((t) => t.id).filter((id): id is string => Boolean(id));
    // Só atualiza IDs que já são do usuário — um ID de outra conta vira lançamento novo.
    const owned = new Set(
      sent.length
        ? (await this.prisma.transaction.findMany({ where: { userId, id: { in: sent } }, select: { id: true } })).map((r) => r.id)
        : [],
    );
    const used = new Set<string>();
    const keepId = (id?: string) => {
      if (!id || owned.has(id) || used.has(id)) return undefined;
      used.add(id);
      return id;
    };
    const toCreate = items.filter((t) => !t.id || !owned.has(t.id));
    const toUpdate = items.filter((t): t is typeof t & { id: string } => Boolean(t.id && owned.has(t.id)));

    await this.prisma.$transaction(async (tx) => {
      if (toCreate.length) {
        await tx.transaction.createMany({
          data: toCreate.map((t) => ({
            id: keepId(t.id),
            originId: t.originId ?? null,
            externalId: t.externalId ?? null,
            userId,
            accountId,
            categoryId: ids.get(t.category) ?? null,
            kind: t.kind,
            amount: t.amount,
            date: toDbDate(t.date),
            description: t.description,
            method: t.method,
            impulse: t.impulse,
            recurring: t.recurring ?? false,
          })),
        });
      }
      for (const t of toUpdate) {
        // originId/externalId ausentes não apagam o vínculo gravado (undefined = mantém).
        await tx.transaction.update({
          where: { id: t.id },
          data: {
            originId: t.originId ?? undefined,
            externalId: t.externalId ?? undefined,
            categoryId: ids.get(t.category) ?? null,
            kind: t.kind,
            amount: t.amount,
            date: toDbDate(t.date),
            description: t.description,
            method: t.method,
            impulse: t.impulse,
            recurring: t.recurring ?? false,
          },
        });
      }
    });
    return this.list(userId);
  }

  /** externalIds já gravados do usuário — o import pula os que repetirem. */
  async listExternalIds(userId: string, ids: string[]): Promise<Set<string>> {
    if (!ids.length) return new Set();
    const rows = await this.prisma.transaction.findMany({
      where: { userId, externalId: { in: ids } },
      select: { externalId: true },
    });
    return new Set(rows.map((r) => r.externalId!));
  }

  async create(userId: string, input: TransactionInput & { id?: string }): Promise<StoredTransaction> {
    const data = {
      accountId: input.accountId || (await this.primaryAccountId(userId)),
      externalId: input.externalId ?? null,
      // Cópia recorrente restaurada ("desfazer exclusão") precisa manter o originId,
      // senão a próxima materialização gera outra cópia do mesmo mês = duplicata.
      originId: input.originId ?? null,
      categoryId: await this.categoryId(userId, input.category),
      kind: input.kind,
      amount: input.amount,
      date: toDbDate(input.date),
      description: input.description,
      method: input.method,
      impulse: input.impulse,
      recurring: input.recurring ?? false,
    };
    // ID do cliente: upsert faz retry e "desfazer exclusão" idempotentes.
    const row = input.id
      ? await this.prisma.transaction.upsert({
          where: { id: input.id },
          // No update, originId ausente não pode apagar o vínculo com o template
          // (undefined = o Prisma mantém o valor gravado).
          update: { ...data, originId: input.originId ?? undefined },
          create: { id: input.id, userId, ...data },
          include: { category: true },
        })
      : await this.prisma.transaction.create({ data: { userId, ...data }, include: { category: true } });
    return mapRow(row);
  }

  async update(userId: string, id: string, input: TransactionInput): Promise<StoredTransaction | null> {
    const existing = await this.prisma.transaction.findFirst({ where: { id, userId } });
    if (!existing) return null;
    const row = await this.prisma.transaction.update({
      where: { id: existing.id },
      data: {
        categoryId: await this.categoryId(userId, input.category),
        kind: input.kind,
        amount: input.amount,
        date: toDbDate(input.date),
        description: input.description,
        method: input.method,
        impulse: input.impulse,
        recurring: input.recurring ?? false,
      },
      include: { category: true },
    });
    return mapRow(row);
  }

  async remove(userId: string, id: string): Promise<boolean> {
    const result = await this.prisma.transaction.deleteMany({ where: { id, userId } });
    return result.count > 0;
  }
}

/** Repositório em memória para testes automatizados e execução sem PostgreSQL. */
export class InMemoryTransactionStore implements TransactionStore {
  private readonly byUser = new Map<string, StoredTransaction[]>();
  private seq = 1;

  async list(userId: string, month?: string): Promise<StoredTransaction[]> {
    const items = this.byUser.get(userId) ?? [];
    const filtered = month ? items.filter((t) => t.date.startsWith(month)) : items;
    return [...filtered].sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
  }

  async findById(userId: string, id: string): Promise<StoredTransaction | null> {
    return (this.byUser.get(userId) ?? []).find((t) => t.id === id) ?? null;
  }

  async listExternalIds(userId: string, ids: string[]): Promise<Set<string>> {
    const items = this.byUser.get(userId) ?? [];
    const wanted = new Set(ids);
    return new Set(items.filter((t) => t.externalId && wanted.has(t.externalId)).map((t) => t.externalId!));
  }

  async materializeRecurring(userId: string, month: string): Promise<void> {
    const items = this.byUser.get(userId) ?? [];
    const [y, m] = month.split('-').map(Number);
    const templates = items.filter((t) => t.recurring && t.date < `${month}-01`);
    const done = new Set(items.filter((t) => t.originId).map((t) => `${t.originId}|${t.date.slice(0, 7)}`));
    for (const t of templates) {
      let cy = Number(t.date.slice(0, 4));
      let cm = Number(t.date.slice(5, 7)) + 1; // mês seguinte ao do template (1-12)
      if (cm === 13) { cm = 1; cy += 1; }
      while (cy < y || (cy === y && cm <= m)) {
        const key = `${t.id}|${cy}-${String(cm).padStart(2, '0')}`;
        if (!done.has(key)) {
          const lastDay = new Date(cy, cm, 0).getDate();
          const day = Math.min(Number(t.date.slice(8)), lastDay);
          items.push({
            ...t,
            id: `tx_mem_${this.seq++}`,
            recurring: false,
            originId: t.id,
            date: `${cy}-${String(cm).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
          });
          done.add(key);
        }
        cm += 1;
        if (cm === 13) { cm = 1; cy += 1; }
      }
    }
    this.byUser.set(userId, items);
  }

  async upsertMany(userId: string, items: Array<TransactionInput & { id?: string }>): Promise<StoredTransaction[]> {
    const byId = new Map((this.byUser.get(userId) ?? []).map((t) => [t.id, t]));
    for (const t of items) {
      const id = t.id ?? `tx_mem_${this.seq++}`;
      const prev = byId.get(id);
      byId.set(id, {
        ...t,
        recurring: t.recurring ?? false,
        originId: t.originId ?? prev?.originId,
        externalId: t.externalId ?? prev?.externalId,
        id,
      });
    }
    this.byUser.set(userId, [...byId.values()]);
    return this.list(userId);
  }

  async create(userId: string, input: TransactionInput & { id?: string }): Promise<StoredTransaction> {
    const item: StoredTransaction = {
      ...input,
      category: resolveCategorySlug(input.category, input.description, input.kind),
      recurring: input.recurring ?? false,
      id: input.id ?? `tx_mem_${this.seq++}`,
    };
    const items = (this.byUser.get(userId) ?? []).filter((t) => t.id !== item.id);
    this.byUser.set(userId, [item, ...items]);
    return item;
  }

  async update(userId: string, id: string, input: TransactionInput): Promise<StoredTransaction | null> {
    const items = this.byUser.get(userId) ?? [];
    const idx = items.findIndex((t) => t.id === id);
    if (idx < 0) return null;
    const updated: StoredTransaction = {
      ...input,
      category: resolveCategorySlug(input.category, input.description, input.kind),
      recurring: input.recurring ?? false,
      id,
    };
    items[idx] = updated;
    return updated;
  }

  async remove(userId: string, id: string): Promise<boolean> {
    const items = this.byUser.get(userId) ?? [];
    const next = items.filter((t) => t.id !== id);
    if (next.length === items.length) return false;
    this.byUser.set(userId, next);
    return true;
  }
}
