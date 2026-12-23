import { Prisma, PrismaClient } from '@prisma/client';
import { DEMO_EMAIL, DEMO_PROFILE, DEMO_USER_ID, demoFixedBills, demoTransactions } from '../data/demoSeed.js';
import type { PublicAuthUser, StoredUserRecord, UserFinancialProfile } from '../types/domain.js';
import { CATEGORY_NAMES } from '../utils/categorize.js';
import { maskPhone } from '../utils/lgpd.js';

export interface CreateUserInput {
  name: string;
  email: string;
  passwordHash?: string | null;
  provider: 'email' | 'google';
  googleSub?: string | null;
  cpfEncrypted?: string | null;
  cpfHash?: string | null;
  birthDateEncrypted?: string | null;
  termsAcceptedAt?: Date | null;
}

export interface UserStore {
  /** 'memory' = sem PostgreSQL (armazenamento volátil) — o /health não pode dizer "connected". */
  checkHealth(): Promise<'connected' | 'disconnected' | 'memory'>;
  findById(id: string): Promise<StoredUserRecord | null>;
  findByEmail(email: string): Promise<StoredUserRecord | null>;
  findByCpfHash(cpfHash: string): Promise<StoredUserRecord | null>;
  createUser(input: CreateUserInput): Promise<StoredUserRecord>;
  saveOnboardingProfile(userId: string, profile: UserFinancialProfile): Promise<StoredUserRecord>;
  upsertDemoUser(): Promise<StoredUserRecord>;
  /** Redefinição de senha via ticket assinado. */
  updatePassword(userId: string, passwordHash: string): Promise<boolean>;
  /** Marca o e-mail como verificado (link de confirmação). */
  markEmailVerified(userId: string): Promise<boolean>;
  /** LGPD: elimina a conta e todos os dados associados (direito de exclusão). */
  deleteUser(id: string): Promise<boolean>;
  listAccounts(userId: string): Promise<{ id: string; name: string; type: string }[]>;
  createAccount(userId: string, name: string, type: string): Promise<{ id: string; name: string; type: string }>;
  /** Grava (ou limpa, com null) o telefone criptografado usado nos lembretes de WhatsApp. */
  savePhone(userId: string, phoneEncrypted: string | null): Promise<boolean>;
  /** Usuários que podem receber o lembrete diário de boletos (WhatsApp ou e-mail). */
  listUsersForBillReminders(): Promise<StoredUserRecord[]>;
  /** Marca o dia ("aaaa-mm-dd", São Paulo) em que o lembrete de boletos foi enviado. */
  markBillReminderSent(userId: string, dateKey: string): Promise<void>;
}

export function toPublicUser(record: StoredUserRecord): PublicAuthUser {
  const phoneMasked = record.phoneEncrypted ? (maskPhone(record.phoneEncrypted) ?? undefined) : undefined;
  return {
    id: record.id,
    name: record.name,
    email: record.email,
    isConfigured: record.isConfigured,
    provider: record.provider,
    plan: record.plan,
    emailVerified: record.emailVerified,
    termsAcceptedAt: record.termsAcceptedAt,
    hasPhone: Boolean(record.phoneEncrypted),
    ...(phoneMasked ? { phoneMasked } : {}),
    profile: record.profile,
  };
}

function emptyProfile(): UserFinancialProfile {
  return {
    salary: 0,
    extraIncome: 0,
    fixedBills: [],
    subscriptions: [],
    categoryBudgets: [],
    piggyBanks: [],
  };
}

type PrismaUserRow = Prisma.UserGetPayload<{ include: { categories: true } }>;

function mapPrismaUser(row: PrismaUserRow): StoredUserRecord {
  const categoryBudgets = row.categories.map((cat) => ({
    id: cat.slug,
    name: cat.name,
    limit: Number(cat.monthlyLimit),
    spent: 0,
    color: cat.color,
    background: cat.background,
  }));

  const onboardingAnswers = row.onboardingAnswers
    ? (row.onboardingAnswers as unknown as UserFinancialProfile['onboarding'])
    : undefined;

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.passwordHash,
    provider: row.provider,
    googleSub: row.googleSub,
    cpfEncrypted: row.cpfEncrypted,
    cpfHash: row.cpfHash,
    birthDateEncrypted: row.birthDateEncrypted,
    phoneEncrypted: row.phoneEncrypted,
    billReminderSentOn: row.billReminderSentOn,
    termsAcceptedAt: row.termsAcceptedAt ? row.termsAcceptedAt.toISOString() : undefined,
    isConfigured: row.isConfigured,
    plan: row.plan,
    emailVerified: Boolean(row.emailVerifiedAt),
    profile: {
      salary: Number(row.salary),
      extraIncome: Number(row.extraIncome),
      fixedBills: (row.fixedBills as unknown as UserFinancialProfile['fixedBills']) ?? [],
      subscriptions: (row.subscriptions as unknown as UserFinancialProfile['subscriptions']) ?? [],
      categoryBudgets,
      piggyBanks: (row.piggyBanks as unknown as UserFinancialProfile['piggyBanks']) ?? [],
      ...(onboardingAnswers ? { onboarding: onboardingAnswers } : {}),
    },
  };
}

export class PrismaUserStore implements UserStore {
  constructor(private readonly prisma: PrismaClient) {}

  async checkHealth(): Promise<'connected' | 'disconnected' | 'memory'> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return 'connected';
    } catch {
      return 'disconnected';
    }
  }

  async findById(id: string): Promise<StoredUserRecord | null> {
    const row = await this.prisma.user.findUnique({
      where: { id },
      include: { categories: true },
    });
    return row ? mapPrismaUser(row) : null;
  }

  async findByEmail(email: string): Promise<StoredUserRecord | null> {
    const row = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
      include: { categories: true },
    });
    return row ? mapPrismaUser(row) : null;
  }

  async findByCpfHash(cpfHash: string): Promise<StoredUserRecord | null> {
    const row = await this.prisma.user.findUnique({
      where: { cpfHash },
      include: { categories: true },
    });
    return row ? mapPrismaUser(row) : null;
  }

  async createUser(input: CreateUserInput): Promise<StoredUserRecord> {
    const row = await this.prisma.user.create({
      data: {
        name: input.name,
        email: input.email.trim().toLowerCase(),
        passwordHash: input.passwordHash ?? null,
        provider: input.provider,
        googleSub: input.googleSub ?? null,
        cpfEncrypted: input.cpfEncrypted ?? null,
        cpfHash: input.cpfHash ?? null,
        birthDateEncrypted: input.birthDateEncrypted ?? null,
        termsAcceptedAt: input.termsAcceptedAt ?? null,
        emailVerifiedAt: input.provider === 'google' ? new Date() : null,
        accounts: {
          create: {
            name: 'Conta principal',
            type: 'checking',
            balance: 0,
          },
        },
      },
      include: { categories: true },
    });
    return mapPrismaUser(row);
  }

  async saveOnboardingProfile(userId: string, profile: UserFinancialProfile): Promise<StoredUserRecord> {
    const row = await this.prisma.$transaction(async (tx) => {
      // Atualiza as categorias no lugar (nunca apaga): apagar deixava as transações
      // sem categoria (category_id vira NULL) e elas apareciam como "Outros".
      const slugs = profile.categoryBudgets.map((cat) => cat.id);
      for (const cat of profile.categoryBudgets) {
        const fields = { name: cat.name, monthlyLimit: cat.limit, color: cat.color, background: cat.background };
        await tx.category.upsert({
          where: { userId_slug: { userId, slug: cat.id } },
          update: fields,
          create: { userId, slug: cat.id, ...fields },
        });
      }
      // Limite removido: a categoria fica (pode ter transações), só o limite volta a zero.
      await tx.category.updateMany({
        where: { userId, slug: { notIn: slugs } },
        data: { monthlyLimit: 0 },
      });

      const initialBalance = Number(profile.salary || 0) + Number(profile.extraIncome || 0);
      const primaryAccount = await tx.account.findFirst({ where: { userId } });
      if (primaryAccount) {
        await tx.account.update({
          where: { id: primaryAccount.id },
          data: { balance: initialBalance },
        });
      } else {
        await tx.account.create({
          data: {
            userId,
            name: 'Conta principal',
            type: 'checking',
            balance: initialBalance,
          },
        });
      }

      return tx.user.update({
        where: { id: userId },
        data: {
          isConfigured: true,
          salary: profile.salary,
          extraIncome: profile.extraIncome,
          fixedBills: profile.fixedBills as unknown as Prisma.InputJsonValue,
          subscriptions: profile.subscriptions as unknown as Prisma.InputJsonValue,
          piggyBanks: profile.piggyBanks as unknown as Prisma.InputJsonValue,
          onboardingAnswers: profile.onboarding
            ? (profile.onboarding as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
        },
        include: { categories: true },
      });
    });

    return mapPrismaUser(row);
  }

  async updatePassword(userId: string, passwordHash: string): Promise<boolean> {
    try {
      await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
      return true;
    } catch {
      return false;
    }
  }

  async markEmailVerified(userId: string): Promise<boolean> {
    try {
      await this.prisma.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
      return true;
    } catch {
      return false;
    }
  }

  async listAccounts(userId: string) {
    const rows = await this.prisma.account.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
    return rows.map((r) => ({ id: r.id, name: r.name, type: r.type }));
  }

  async createAccount(userId: string, name: string, type: string) {
    const row = await this.prisma.account.create({ data: { userId, name, type: type as Prisma.AccountCreateInput['type'] } });
    return { id: row.id, name: row.name, type: row.type };
  }

  async deleteUser(id: string): Promise<boolean> {
    const existing = await this.prisma.user.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return false;
    await this.prisma.user.delete({ where: { id } });
    return true;
  }

  async savePhone(userId: string, phoneEncrypted: string | null): Promise<boolean> {
    try {
      await this.prisma.user.update({ where: { id: userId }, data: { phoneEncrypted } });
      return true;
    } catch {
      return false;
    }
  }

  async listUsersForBillReminders(): Promise<StoredUserRecord[]> {
    // Só quem completou o onboarding pode ter boletos cadastrados no perfil.
    const rows = await this.prisma.user.findMany({
      where: { isConfigured: true },
      include: { categories: true },
    });
    return rows.map(mapPrismaUser);
  }

  async markBillReminderSent(userId: string, dateKey: string): Promise<void> {
    await this.prisma.user.update({ where: { id: userId }, data: { billReminderSentOn: dateKey } });
  }

  async upsertDemoUser(): Promise<StoredUserRecord> {
    const row = await this.prisma.$transaction(async (tx) => {
      await tx.user.upsert({
        where: { id: DEMO_USER_ID },
        update: {
          name: 'Júlia Mendes',
          email: DEMO_EMAIL,
          isConfigured: true,
          // A demo mostra o app completo (gráfico do ano, sem tetos): é Premium no banco e no app
          plan: 'premium',
          salary: DEMO_PROFILE.salary,
          extraIncome: DEMO_PROFILE.extraIncome,
          fixedBills: demoFixedBills() as unknown as Prisma.InputJsonValue,
          subscriptions: DEMO_PROFILE.subscriptions as unknown as Prisma.InputJsonValue,
          piggyBanks: DEMO_PROFILE.piggyBanks as unknown as Prisma.InputJsonValue,
        },
        create: {
          id: DEMO_USER_ID,
          name: 'Júlia Mendes',
          email: DEMO_EMAIL,
          provider: 'email',
          isConfigured: true,
          plan: 'premium',
          salary: DEMO_PROFILE.salary,
          extraIncome: DEMO_PROFILE.extraIncome,
          fixedBills: demoFixedBills() as unknown as Prisma.InputJsonValue,
          subscriptions: DEMO_PROFILE.subscriptions as unknown as Prisma.InputJsonValue,
          piggyBanks: DEMO_PROFILE.piggyBanks as unknown as Prisma.InputJsonValue,
          accounts: {
            create: {
              name: 'Conta principal',
              type: 'checking',
              balance: DEMO_PROFILE.salary + DEMO_PROFILE.extraIncome,
            },
          },
        },
      });

      await tx.category.deleteMany({ where: { userId: DEMO_USER_ID } });
      await tx.category.createMany({
        data: DEMO_PROFILE.categoryBudgets.map((cat) => ({
          userId: DEMO_USER_ID,
          slug: cat.id,
          name: cat.name,
          monthlyLimit: cat.limit,
          color: cat.color,
          background: cat.background,
        })),
      });
      // Categorias usadas pelo extrato que não têm limite (Salário, Renda extra, Assinaturas):
      // sem a linha em Category essas transações ficavam sem categoria e apareciam como "Outros".
      const budgetSlugs = new Set(DEMO_PROFILE.categoryBudgets.map((c) => c.id));
      const extraSlugs = [...new Set(demoTransactions(0, new Date()).map((t) => t.categorySlug))].filter(
        (slug): slug is string => !!slug && !budgetSlugs.has(slug) && !!CATEGORY_NAMES[slug],
      );
      if (extraSlugs.length) {
        await tx.category.createMany({
          data: extraSlugs.map((slug) => ({ userId: DEMO_USER_ID, slug, name: CATEGORY_NAMES[slug], monthlyLimit: 0 })),
        });
      }
      const cats = await tx.category.findMany({ where: { userId: DEMO_USER_ID }, select: { id: true, slug: true } });
      const catId = new Map(cats.map((c) => [c.slug, c.id]));

      // Extrato da Júlia no banco: sem ele o Dashboard calcula tudo zerado
      // (os `spent` do perfil só servem ao fallback em memória do front).
      await tx.transaction.deleteMany({ where: { userId: DEMO_USER_ID } });
      const now = new Date();
      await tx.transaction.createMany({
        data: [0, 1, 2, 3].flatMap((back) =>
          demoTransactions(back, now).map((t) => ({
            userId: DEMO_USER_ID,
            categoryId: t.categorySlug ? (catId.get(t.categorySlug) ?? null) : null,
            kind: t.kind,
            amount: t.amount,
            date: new Date(now.getFullYear(), now.getMonth() - back, t.day),
            description: t.description,
            method: t.method,
            impulse: t.impulse,
          })),
        ),
      });

      return tx.user.findUniqueOrThrow({
        where: { id: DEMO_USER_ID },
        include: { categories: true },
      });
    });

    return mapPrismaUser(row);
  }
}

/**
 * Repositório em memória exclusivo para testes automatizados e execução sem PostgreSQL ativo.
 */
export class InMemoryUserStore implements UserStore {
  private readonly users = new Map<string, StoredUserRecord>();
  private seq = 1;

  async checkHealth(): Promise<'connected' | 'disconnected' | 'memory'> {
    return 'memory';
  }

  async findById(id: string): Promise<StoredUserRecord | null> {
    return this.users.get(id) ?? null;
  }

  async findByEmail(email: string): Promise<StoredUserRecord | null> {
    const clean = email.trim().toLowerCase();
    for (const user of this.users.values()) {
      if (user.email === clean) return user;
    }
    return null;
  }

  async findByCpfHash(cpfHash: string): Promise<StoredUserRecord | null> {
    for (const user of this.users.values()) {
      if (user.cpfHash === cpfHash) return user;
    }
    return null;
  }

  async createUser(input: CreateUserInput): Promise<StoredUserRecord> {
    const record: StoredUserRecord = {
      id: `usr_mem_${this.seq++}`,
      name: input.name,
      email: input.email.trim().toLowerCase(),
      passwordHash: input.passwordHash ?? null,
      provider: input.provider,
      googleSub: input.googleSub ?? null,
      cpfEncrypted: input.cpfEncrypted ?? null,
      cpfHash: input.cpfHash ?? null,
      birthDateEncrypted: input.birthDateEncrypted ?? null,
      termsAcceptedAt: input.termsAcceptedAt ? input.termsAcceptedAt.toISOString() : undefined,
      isConfigured: false,
      plan: 'free',
      emailVerified: input.provider === 'google',
      profile: emptyProfile(),
    };
    this.users.set(record.id, record);
    return record;
  }

  async saveOnboardingProfile(userId: string, profile: UserFinancialProfile): Promise<StoredUserRecord> {
    const current = this.users.get(userId);
    if (!current) {
      throw new Error('Usuário não encontrado.');
    }
    const updated: StoredUserRecord = {
      ...current,
      isConfigured: true,
      profile,
    };
    this.users.set(userId, updated);
    return updated;
  }

  async upsertDemoUser(): Promise<StoredUserRecord> {
    const existing = this.users.get(DEMO_USER_ID);
    if (existing) return existing;

    const demo: StoredUserRecord = {
      id: DEMO_USER_ID,
      name: 'Júlia Mendes',
      email: DEMO_EMAIL,
      provider: 'email',
      isConfigured: true,
      plan: 'premium',
      emailVerified: true,
      profile: { ...structuredClone(DEMO_PROFILE), fixedBills: demoFixedBills() },
    };
    this.users.set(DEMO_USER_ID, demo);
    return demo;
  }

  async markEmailVerified(userId: string): Promise<boolean> {
    const user = this.users.get(userId);
    if (!user) return false;
    this.users.set(userId, { ...user, emailVerified: true });
    return true;
  }

  async updatePassword(userId: string, passwordHash: string): Promise<boolean> {
    const user = this.users.get(userId);
    if (!user) return false;
    this.users.set(userId, { ...user, passwordHash });
    return true;
  }

  private readonly accounts = new Map<string, { id: string; name: string; type: string }[]>();
  private accountSeq = 1;

  async listAccounts(userId: string) {
    return this.accounts.get(userId) ?? [{ id: 'acc_main', name: 'Conta principal', type: 'checking' }];
  }

  async createAccount(userId: string, name: string, type: string) {
    const acc = { id: `acc_mem_${this.accountSeq++}`, name, type };
    const list = this.accounts.get(userId) ?? [{ id: 'acc_main', name: 'Conta principal', type: 'checking' }];
    this.accounts.set(userId, [...list, acc]);
    return acc;
  }

  async deleteUser(id: string): Promise<boolean> {
    return this.users.delete(id);
  }

  async savePhone(userId: string, phoneEncrypted: string | null): Promise<boolean> {
    const user = this.users.get(userId);
    if (!user) return false;
    this.users.set(userId, { ...user, phoneEncrypted });
    return true;
  }

  async listUsersForBillReminders(): Promise<StoredUserRecord[]> {
    return [...this.users.values()].filter((u) => u.isConfigured);
  }

  async markBillReminderSent(userId: string, dateKey: string): Promise<void> {
    const user = this.users.get(userId);
    if (user) this.users.set(userId, { ...user, billReminderSentOn: dateKey });
  }

}
