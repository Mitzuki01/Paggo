import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';
import { InMemoryUserStore } from '../src/repositories/userRepository.js';
import { InMemoryTransactionStore } from '../src/repositories/transactionRepository.js';
import { normalizePhone } from '../src/utils/reminders.js';

async function startTestServer() {
  const store = new InMemoryUserStore();
  const app = createApp(store, new InMemoryTransactionStore());
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}/api`,
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}

async function register(baseUrl: string, email: string) {
  const res = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Teste WhatsApp',
      email,
      password: 'SenhaForte123',
      cpf: '529.982.247-25',
      birthDate: '1995-05-10',
      termsAccepted: true,
      provider: 'email',
    }),
  });
  assert.equal(res.status, 201);
  return ((await res.json()) as { token: string }).token;
}

const auth = (token: string) => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${token}` });

// ---------- normalizePhone ----------

test('normalizePhone: formatos brasileiros viram DDI sem "+"', () => {
  assert.equal(normalizePhone('(11) 98765-4321'), '5511987654321');
  assert.equal(normalizePhone('11 3456-7890'), '551134567890');
  assert.equal(normalizePhone('+55 11 98765-4321'), '5511987654321');
  assert.equal(normalizePhone('0055 11 98765-4321'), '5511987654321');
  assert.equal(normalizePhone('011 98765-4321'), '5511987654321');
});

test('normalizePhone: rejeita o que não é telefone BR', () => {
  assert.equal(normalizePhone('123'), null);
  assert.equal(normalizePhone(''), null);
  assert.equal(normalizePhone('abc'), null);
  assert.equal(normalizePhone('1198765'), null); // DDD sem número completo
  assert.equal(normalizePhone('551198765432100'), null); // longo demais
});

// ---------- PUT /profile/phone ----------

test('PUT /profile/phone: valida, grava criptografado e devolve só o mascarado', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const token = await register(baseUrl, `wa${Date.now()}@paggo.com`);

    // Inválido → 400
    const bad = await fetch(`${baseUrl}/profile/phone`, {
      method: 'PUT',
      headers: auth(token),
      body: JSON.stringify({ phone: '123' }),
    });
    assert.equal(bad.status, 400);

    // Válido → hasPhone + máscara, nunca o número inteiro
    const ok = await fetch(`${baseUrl}/profile/phone`, {
      method: 'PUT',
      headers: auth(token),
      body: JSON.stringify({ phone: '(11) 98765-4321' }),
    });
    assert.equal(ok.status, 200);
    const me1 = ((await (await fetch(`${baseUrl}/auth/me`, { headers: auth(token) })).json()) as {
      user: { hasPhone?: boolean; phoneMasked?: string };
    }).user;
    assert.equal(me1.hasPhone, true);
    assert.ok(me1.phoneMasked?.includes('4321'));
    assert.ok(!me1.phoneMasked?.includes('98765'));

    // Limpar → hasPhone false
    const clear = await fetch(`${baseUrl}/profile/phone`, {
      method: 'PUT',
      headers: auth(token),
      body: JSON.stringify({ phone: '' }),
    });
    assert.equal(clear.status, 200);
    const me2 = ((await (await fetch(`${baseUrl}/auth/me`, { headers: auth(token) })).json()) as {
      user: { hasPhone?: boolean };
    }).user;
    assert.equal(me2.hasPhone, false);
  } finally {
    await close();
  }
});

// ---------- POST /reminders/whatsapp ----------

test('POST /reminders/whatsapp: sem telefone cadastrado responde 400 no_phone', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const token = await register(baseUrl, `wa2${Date.now()}@paggo.com`);
    const res = await fetch(`${baseUrl}/reminders/whatsapp`, {
      method: 'POST',
      headers: auth(token),
      body: JSON.stringify({ type: 'saving' }),
    });
    // Com Nvoip configurado no .env o fluxo chega na validação de domínio:
    // usuário sem telefone → 400. Sem credenciais Nvoip seria 503 antes disso.
    const body = (await res.json()) as { code?: string };
    assert.ok(res.status === 400 || res.status === 503);
    if (res.status === 400) assert.equal(body.code, 'no_phone');
  } finally {
    await close();
  }
});
