import test from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryUserStore } from '../src/repositories/userRepository.js';
import { runBillReminderTick, type BillReminderSenders } from '../src/utils/billReminderScheduler.js';
import { saoPauloNow } from '../src/utils/reminders.js';
import type { StoredUserRecord } from '../src/types/domain.js';

/**
 * Lembrete diário de boletos (issue #13): WhatsApp para quem cadastrou telefone,
 * e-mail para os demais — com dedup diário e retentativa em caso de falha.
 * Os senders são injetados para não depender de Nvoip/SMTP reais.
 */

async function makeUser(
  store: InMemoryUserStore,
  opts: { phone?: boolean; dueDay?: number } = {},
): Promise<StoredUserRecord> {
  const today = saoPauloNow().getDate();
  const user = await store.createUser({
    name: 'Fulana Teste',
    email: `u${Math.random().toString(36).slice(2)}@paggo.com`,
    passwordHash: 'hash',
    provider: 'email',
  });
  await store.saveOnboardingProfile(user.id, {
    salary: 1800,
    extraIncome: 0,
    fixedBills: [
      { id: 'b1', title: 'Conta de luz', value: 120, dueDay: opts.dueDay ?? today, category: 'casa', status: 'Pendente' },
    ],
    subscriptions: [],
    categoryBudgets: [],
    piggyBanks: [],
  });
  if (opts.phone) await store.savePhone(user.id, 'telefone-criptografado');
  return (await store.findById(user.id))!;
}

const collector = () => {
  const calls: StoredUserRecord[] = [];
  const sender = async (u: StoredUserRecord) => {
    calls.push(u);
  };
  return { calls, sender };
};

test('lembrete diário: usuário sem WhatsApp recebe por e-mail e não repete no dia', async () => {
  const store = new InMemoryUserStore();
  await makeUser(store);
  const email = collector();
  const senders: BillReminderSenders = { email: email.sender };

  const first = await runBillReminderTick(store, senders);
  assert.equal(first.sent, 1);
  assert.equal(email.calls.length, 1);

  // Dedup: mesmo dia não envia de novo
  const second = await runBillReminderTick(store, senders);
  assert.equal(second.sent, 0);
  assert.equal(second.skipped, 1);
  assert.equal(email.calls.length, 1);
});

test('lembrete diário: usuário com telefone vai por WhatsApp, não por e-mail', async () => {
  const store = new InMemoryUserStore();
  await makeUser(store, { phone: true });
  const whatsapp = collector();
  const email = collector();

  const res = await runBillReminderTick(store, { whatsapp: whatsapp.sender, email: email.sender });
  assert.equal(res.sent, 1);
  assert.equal(whatsapp.calls.length, 1);
  assert.equal(email.calls.length, 0);
});

test('lembrete diário: sem boleto pedindo atenção, nada é enviado', async () => {
  const store = new InMemoryUserStore();
  const user = await makeUser(store);
  // Boleto já pago neste mês: não pede atenção em nenhuma data.
  const today = saoPauloNow();
  const monthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const profile = user.profile;
  await store.saveOnboardingProfile(user.id, {
    ...profile,
    fixedBills: profile.fixedBills.map((b) => ({ ...b, paidMonth: monthKey })),
  });
  const email = collector();

  const res = await runBillReminderTick(store, { email: email.sender });
  assert.equal(res.sent, 0);
  assert.equal(res.skipped, 1);
  assert.equal(email.calls.length, 0);
});

test('lembrete diário: falha no envio não marca o dia — próxima passada tenta de novo', async () => {
  const store = new InMemoryUserStore();
  await makeUser(store);
  let calls = 0;
  const failing = async () => {
    calls++;
    throw new Error('SMTP fora do ar');
  };

  const first = await runBillReminderTick(store, { email: failing });
  assert.equal(first.sent, 0);
  assert.equal(calls, 1);

  const second = await runBillReminderTick(store, { email: failing });
  assert.equal(second.sent, 0);
  assert.equal(calls, 2);
});

test('lembrete diário: sem nenhum canal configurado, sai cedo sem olhar usuários', async () => {
  const store = new InMemoryUserStore();
  await makeUser(store);
  const res = await runBillReminderTick(store, {});
  assert.deepEqual(res, { sent: 0, skipped: 0 });
});
