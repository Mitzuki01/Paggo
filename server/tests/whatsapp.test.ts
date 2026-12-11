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

/**
 * Intercepta a Nvoip: o token OAuth e o sendTemplates respondem de mentira e o
 * código de confirmação é capturado do corpo da mensagem — o teste funciona
 * tanto com credenciais reais no .env quanto sem Nvoip (aí o código vem em devCode).
 */
const realFetch = globalThis.fetch;
let capturedCode: string | null = null;
function mockNvoip() {
  capturedCode = null;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('api.nvoip.com.br/auth')) {
      return new Response(JSON.stringify({ access_token: 'fake-token', expires_in: 3600 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('api.nvoip.com.br/v3/wa/sendTemplates')) {
      const body = JSON.parse(String(init?.body ?? '{}')) as { bodyVariables?: string[] };
      capturedCode = /Paggo: (\d{6})/.exec(body.bodyVariables?.[1] ?? '')?.[1] ?? null;
      return new Response('{}', { status: 200 });
    }
    return realFetch(input, init);
  }) as typeof fetch;
}
const restoreFetch = () => {
  globalThis.fetch = realFetch;
};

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

test('PUT /profile/phone: valida e pede código; número só vale depois de confirmado', async () => {
  const { baseUrl, close } = await startTestServer();
  mockNvoip();
  try {
    const token = await register(baseUrl, `wa${Date.now()}@paggo.com`);
    const me = () =>
      fetch(`${baseUrl}/auth/me`, { headers: auth(token) }).then((r) => r.json()) as Promise<{
        user: { hasPhone?: boolean; phoneMasked?: string };
      }>;

    // Inválido → 400
    const bad = await fetch(`${baseUrl}/profile/phone`, {
      method: 'PUT',
      headers: auth(token),
      body: JSON.stringify({ phone: '123' }),
    });
    assert.equal(bad.status, 400);

    // Válido → pendente de confirmação; hasPhone continua false (LGPD: sem código, sem dados)
    const ok = await fetch(`${baseUrl}/profile/phone`, {
      method: 'PUT',
      headers: auth(token),
      body: JSON.stringify({ phone: '(11) 98765-4321' }),
    });
    assert.equal(ok.status, 200);
    const saved = (await ok.json()) as { pendingVerification?: boolean; devCode?: string };
    assert.equal(saved.pendingVerification, true);
    const code = saved.devCode ?? capturedCode; // sem Nvoip vem no corpo; com Nvoip, da mensagem enviada
    assert.ok(code);
    assert.equal((await me()).user.hasPhone, false);

    // Código errado → 400 e continua sem telefone
    const wrong = await fetch(`${baseUrl}/profile/phone/verify`, {
      method: 'POST',
      headers: auth(token),
      body: JSON.stringify({ code: code === '000000' ? '111111' : '000000' }),
    });
    assert.equal(wrong.status, 400);
    assert.equal((await me()).user.hasPhone, false);

    // Código certo → verificado: hasPhone + máscara, nunca o número inteiro
    const verify = await fetch(`${baseUrl}/profile/phone/verify`, {
      method: 'POST',
      headers: auth(token),
      body: JSON.stringify({ code }),
    });
    assert.equal(verify.status, 200);
    const me1 = (await me()).user;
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
    assert.equal((await me()).user.hasPhone, false);
  } finally {
    restoreFetch();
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
