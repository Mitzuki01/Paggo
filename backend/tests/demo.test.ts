import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { InMemoryUserStore } from '../src/repositories/userRepository.js';
import { InMemoryTransactionStore } from '../src/repositories/transactionRepository.js';
import { DEMO_EMAIL } from '../src/data/demoSeed.js';

async function startTestServer() {
  const store = new InMemoryUserStore();
  const transactions = new InMemoryTransactionStore();
  const app = createApp(store, transactions);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}/api`,
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}

const post = (baseUrl: string, path: string, body?: unknown, token?: string) =>
  fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

test('demo desligada (ENABLE_DEMO=false): /auth/demo responde 404 e login demo é recusado', async () => {
  env.enableDemo = false;
  const srv = await startTestServer();
  try {
    const demo = await post(srv.baseUrl, '/auth/demo');
    assert.equal(demo.status, 404);

    // Nem com senha, nem sem: o e-mail demo não é atalho quando a flag está off
    for (const password of ['', 'qualquer-coisa']) {
      const login = await post(srv.baseUrl, '/auth/login', { email: DEMO_EMAIL, password });
      assert.equal(login.status, 401);
    }

    // Não existe mais rota que diga se um e-mail tem conta (a demo inclusive)
    const check = await fetch(`${srv.baseUrl}/auth/check-email?email=${encodeURIComponent(DEMO_EMAIL)}`);
    assert.notEqual(check.status, 200);
    assert.ok(!(await check.text()).includes('registered'));
  } finally {
    await srv.close();
  }
});

test('demo ligada: login exige DEMO_PASSWORD e o token não escreve em lugar nenhum', async () => {
  env.enableDemo = true;
  env.demoPassword = 'segredo-demo-123';
  const srv = await startTestServer();
  try {
    // Sem senha / senha errada: recusado
    assert.equal((await post(srv.baseUrl, '/auth/login', { email: DEMO_EMAIL, password: '' })).status, 401);
    assert.equal((await post(srv.baseUrl, '/auth/login', { email: DEMO_EMAIL, password: 'errada' })).status, 401);

    // Senha correta (da env): entra como demo
    const ok = await post(srv.baseUrl, '/auth/login', { email: DEMO_EMAIL, password: 'segredo-demo-123' });
    assert.equal(ok.status, 200);
    const { token } = (await ok.json()) as { token: string };

    // Leitura funciona…
    const read = await fetch(`${srv.baseUrl}/transactions`, { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(read.status, 200);

    // …mas nenhuma escrita passa (transação, onboarding, cofrinho)
    for (const path of ['/transactions', '/onboarding', '/piggy-banks']) {
      const res = await post(srv.baseUrl, path, {}, token);
      assert.equal(res.status, 403, `${path} deveria bloquear escrita do demo`);
      assert.equal(((await res.json()) as { readOnly?: boolean }).readOnly, true);
    }

    // Exceções do roteiro da demo: cofrinho, plano da IA e chat são liberados
    const deposit = await post(srv.baseUrl, '/piggy-banks/1/deposit', { amount: 50 }, token);
    assert.equal(deposit.status, 200);
    const plan = await post(srv.baseUrl, '/ai/plan', {}, token);
    assert.notEqual(plan.status, 403, '/ai/plan é do roteiro da demo');
    const chat = await post(srv.baseUrl, '/assistant/chat', { message: 'Posso pedir pizza?' }, token);
    assert.notEqual(chat.status, 403, '/assistant/chat é do roteiro da demo');
    const withdraw = await post(srv.baseUrl, '/piggy-banks/1/withdraw', { amount: 10 }, token);
    assert.equal(withdraw.status, 200);
  } finally {
    await srv.close();
    env.enableDemo = false;
    env.demoPassword = '';
  }
});
