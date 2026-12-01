import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';
import { InMemoryUserStore } from '../src/repositories/userRepository.js';
import { freePlanViolation } from '../src/utils/planLimits.js';

/** Plano grátis: até 3 limites, 3 assinaturas e 3 cofrinhos em andamento, também pelo POST /onboarding. */

async function startTestServer() {
  const store = new InMemoryUserStore();
  const server = http.createServer(createApp(store));
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  return {
    store,
    baseUrl: `http://127.0.0.1:${port}/api`,
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}

const budget = (id: string, limit = 100) => ({ id, name: id, limit, spent: 0, color: '#000', background: '#fff' });
const sub = (id: string) => ({ id, name: `Serviço ${id}`, price: 10, dueDay: 5, service: 'other' as const });
const goal = (id: number, saved = 0) => ({ id, title: `Meta ${id}`, description: '', savedAmount: saved, goalAmount: 100, progress: saved, progressColor: '#000' });

const profile = (limits: number, subs: number, goals: number, doneGoals = 0) => ({
  salary: 3000,
  extraIncome: 0,
  fixedBills: [],
  subscriptions: Array.from({ length: subs }, (_, i) => sub(String(i))),
  categoryBudgets: ['alimentacao', 'transporte', 'casa', 'lazer', 'saude'].slice(0, limits).map((id) => budget(id)),
  piggyBanks: [
    ...Array.from({ length: goals }, (_, i) => goal(i + 1)),
    ...Array.from({ length: doneGoals }, (_, i) => goal(100 + i, 100)),
  ],
});

async function registerAndToken(baseUrl: string) {
  const res = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Rita Plano', email: 'rita.plano@paggo.com', password: 'SenhaForte123', cpf: '529.982.247-25', birthDate: '1970-02-02', provider: 'email' }),
  });
  return ((await res.json()) as { token: string }).token;
}

const save = (baseUrl: string, token: string, body: unknown) =>
  fetch(`${baseUrl}/onboarding`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });

test('grátis: salva até 3 de cada e recusa o 4º limite, a 4ª assinatura e o 4º cofrinho', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const token = await registerAndToken(baseUrl);
    assert.equal((await save(baseUrl, token, profile(3, 3, 3))).status, 200);

    for (const extra of [profile(4, 3, 3), profile(3, 4, 3), profile(3, 3, 4)]) {
      const res = await save(baseUrl, token, extra);
      assert.equal(res.status, 403);
      assert.equal(((await res.json()) as { planLimit: boolean }).planLimit, true);
    }
    // Cofrinho concluído não conta
    assert.equal((await save(baseUrl, token, profile(3, 3, 3, 2))).status, 200);
  } finally {
    await close();
  }
});

test('premium salva sem teto', async () => {
  const { baseUrl, store, close } = await startTestServer();
  try {
    const token = await registerAndToken(baseUrl);
    const user = await store.findByEmail('rita.plano@paggo.com');
    assert.ok(user);
    (user as { plan: string }).plan = 'premium';
    assert.equal((await save(baseUrl, token, profile(5, 6, 5))).status, 200);
  } finally {
    await close();
  }
});

test('quem já tinha mais itens antes da regra não fica travado, só não aumenta', () => {
  const antes = profile(5, 3, 3);
  assert.equal(freePlanViolation(antes, profile(5, 3, 3)), null);
  assert.equal(freePlanViolation(antes, profile(4, 3, 3)), null);
  assert.match(freePlanViolation(antes, { ...profile(5, 3, 3), categoryBudgets: [...profile(5, 3, 3).categoryBudgets, budget('educacao')] }) ?? '', /limites/);
});
