import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';
import { InMemoryUserStore } from '../src/repositories/userRepository.js';
import { InMemoryTransactionStore } from '../src/repositories/transactionRepository.js';
import { env } from '../src/config/env.js';
import { clearSerproTokenCache } from '../src/utils/serpro.js';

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

const VALID_CPF = '529.982.247-25';
const VALID_CPF_2 = '111.444.777-35';
const register = (baseUrl: string, email: string, cpf = VALID_CPF, birthDate = '1995-05-10') =>
  fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Teste Serpro',
      email,
      password: 'SenhaForte123',
      cpf,
      birthDate,
      provider: 'email',
    }),
  });

/**
 * Intercepta o Serpro: /token devolve um Bearer de mentira e a consulta CPF
 * responde conforme o cenário pedido pelo teste. Conta as chamadas para
 * conferir o cache do token e captura a URL da consulta (CPF + nascimento).
 */
const realFetch = globalThis.fetch;
let tokenCalls = 0;
let consultaCalls = 0;
let lastConsultaUrl = '';
let consultaStatus = 200;
let consultaBody: unknown = { situacao: { codigo: '0', descricao: 'Regular' } };

function mockSerpro() {
  tokenCalls = 0;
  consultaCalls = 0;
  lastConsultaUrl = '';
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === 'https://gateway.apiserpro.serpro.gov.br/token') {
      tokenCalls += 1;
      assert.equal(
        (init?.headers as Record<string, string>)?.Authorization,
        `Basic ${Buffer.from('chave-fake:segredo-fake').toString('base64')}`,
      );
      return new Response(JSON.stringify({ access_token: 'fake-serpro-token', expires_in: 3600 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('gateway.apiserpro.serpro.gov.br/consulta-cpf')) {
      consultaCalls += 1;
      lastConsultaUrl = url;
      return new Response(JSON.stringify(consultaBody), {
        status: consultaStatus,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return realFetch(input, init);
  }) as typeof fetch;
}
const restoreFetch = () => {
  globalThis.fetch = realFetch;
};

function withSerpro(fn: () => Promise<void>) {
  return async () => {
    env.serproConsumerKey = 'chave-fake';
    env.serproConsumerSecret = 'segredo-fake';
    clearSerproTokenCache();
    mockSerpro();
    try {
      await fn();
    } finally {
      env.serproConsumerKey = '';
      env.serproConsumerSecret = '';
      clearSerproTokenCache();
      restoreFetch();
    }
  };
}

test(
  'register: CPF regular no Serpro → 201 e nascimento vai no formato DDMMAAAA',
  withSerpro(async () => {
    const { baseUrl, close } = await startTestServer();
    try {
      const res = await register(baseUrl, `serpro${Date.now()}@paggo.com`);
      assert.equal(res.status, 201);
      assert.equal(tokenCalls, 1);
      assert.equal(consultaCalls, 1);
      // v3: /consulta-cpf-df/v3/cpf/{cpf}/{ddmmaaaa}
      assert.match(lastConsultaUrl, /consulta-cpf-df\/v3\/cpf\/52998224725\/10051995$/);
    } finally {
      await close();
    }
  }),
);

test(
  'register: CPF não encontrado (404) → 400 com mensagem amigável',
  withSerpro(async () => {
    consultaStatus = 404;
    const { baseUrl, close } = await startTestServer();
    try {
      const res = await register(baseUrl, `serpro404${Date.now()}@paggo.com`);
      assert.equal(res.status, 400);
      const body = (await res.json()) as { error: string };
      assert.match(body.error, /Receita Federal/);
    } finally {
      consultaStatus = 200;
      await close();
    }
  }),
);

test(
  'register: CPF com situação irregular → 400',
  withSerpro(async () => {
    consultaBody = { situacao: { codigo: '5', descricao: 'Pendente de Regularização' } };
    const { baseUrl, close } = await startTestServer();
    try {
      const res = await register(baseUrl, `serproirr${Date.now()}@paggo.com`);
      assert.equal(res.status, 400);
      const body = (await res.json()) as { error: string };
      assert.match(body.error, /pendência/);
    } finally {
      consultaBody = { situacao: { codigo: '0', descricao: 'Regular' } };
      await close();
    }
  }),
);

test(
  'register: Serpro fora do ar (500) → cadastro segue com dígito verificador',
  withSerpro(async () => {
    consultaStatus = 500;
    const { baseUrl, close } = await startTestServer();
    try {
      const res = await register(baseUrl, `serpro500${Date.now()}@paggo.com`);
      assert.equal(res.status, 201);
    } finally {
      consultaStatus = 200;
      await close();
    }
  }),
);

test(
  'register: token Bearer do Serpro fica em cache entre cadastros',
  withSerpro(async () => {
    const { baseUrl, close } = await startTestServer();
    try {
      const r1 = await register(baseUrl, `serproA${Date.now()}@paggo.com`);
      const r2 = await register(baseUrl, `serproB${Date.now()}@paggo.com`, VALID_CPF_2);
      assert.equal(r1.status, 201);
      assert.equal(r2.status, 201);
      assert.equal(tokenCalls, 1);
      assert.equal(consultaCalls, 2);
    } finally {
      await close();
    }
  }),
);

test('register: sem credenciais Serpro, nenhuma chamada externa é feita', async () => {
  const { baseUrl, close } = await startTestServer();
  mockSerpro();
  try {
    const res = await register(baseUrl, `serproOff${Date.now()}@paggo.com`);
    assert.equal(res.status, 201);
    assert.equal(tokenCalls, 0);
    assert.equal(consultaCalls, 0);
  } finally {
    restoreFetch();
    await close();
  }
});
