import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';
import { InMemoryUserStore } from '../src/repositories/userRepository.js';

/** Sessão do app web em cookie httpOnly: o token não fica no corpo nem no localStorage. */

async function startTestServer() {
  const app = createApp(new InMemoryUserStore());
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}/api`,
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}

const WEB = { 'Content-Type': 'application/json', 'X-Paggo-Client': 'web' };
const BODY = {
  name: 'Ana Cookie',
  email: 'ana.cookie@paggo.com',
  password: 'SenhaForte123',
  cpf: '529.982.247-25',
  birthDate: '1990-03-10',
  provider: 'email',
};

/** Pega "paggo_session=..." do Set-Cookie. */
const sessionCookieOf = (res: Response) => {
  const raw = res.headers.get('set-cookie') ?? '';
  return { pair: raw.split(';')[0], raw };
};

test('app web: login guarda o token em cookie httpOnly e devolve só um marcador sem assinatura', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const reg = await fetch(`${baseUrl}/auth/register`, { method: 'POST', headers: WEB, body: JSON.stringify(BODY) });
    assert.equal(reg.status, 201);
    const { pair, raw } = sessionCookieOf(reg);
    assert.match(pair, /^paggo_session=ey/);
    assert.match(raw, /HttpOnly/i);
    assert.match(raw, /Path=\/api/i);

    const body = (await reg.json()) as { token: string };
    assert.ok(body.token.endsWith('.'), 'o corpo não pode trazer a assinatura do token');
    assert.equal(body.token.split('.')[2], '');
    const claims = JSON.parse(Buffer.from(body.token.split('.')[1], 'base64url').toString()) as { email: string };
    assert.equal(claims.email, BODY.email);

    // O marcador não serve como credencial
    const withMarker = await fetch(`${baseUrl}/auth/me`, { headers: { Authorization: `Bearer ${body.token}` } });
    assert.equal(withMarker.status, 401);

    // O cookie serve
    const me = await fetch(`${baseUrl}/auth/me`, { headers: { Cookie: pair } });
    assert.equal(me.status, 200);
  } finally {
    await close();
  }
});

test('cookie: mudança sem o cabeçalho do app é recusada (CSRF) e logout apaga o cookie', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const reg = await fetch(`${baseUrl}/auth/register`, { method: 'POST', headers: WEB, body: JSON.stringify(BODY) });
    const { pair } = sessionCookieOf(reg);

    // Formulário de outro site: manda o cookie, mas não consegue mandar X-Paggo-Client
    const csrf = await fetch(`${baseUrl}/auth/logout`, { method: 'POST', headers: { Cookie: pair } });
    assert.equal(csrf.status, 403);

    const out = await fetch(`${baseUrl}/auth/logout`, { method: 'POST', headers: { ...WEB, Cookie: pair } });
    assert.equal(out.status, 200);
    assert.match(out.headers.get('set-cookie') ?? '', /paggo_session=;/);

    // O token revogado não volta a valer, nem pelo cookie antigo
    const me = await fetch(`${baseUrl}/auth/me`, { headers: { Cookie: pair } });
    assert.equal(me.status, 401);
  } finally {
    await close();
  }
});

test('clientes sem o cabeçalho web continuam recebendo o token no corpo (Bearer)', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const reg = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // Outro e-mail: o teste anterior revogou um token, e a lista de revogados vale para o processo todo
      body: JSON.stringify({ ...BODY, email: 'ana.bearer@paggo.com' }),
    });
    assert.equal(reg.headers.get('set-cookie'), null);
    const { token } = (await reg.json()) as { token: string };
    assert.equal(token.split('.').length, 3);
    assert.ok(token.split('.')[2].length > 10);
    const me = await fetch(`${baseUrl}/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(me.status, 200);
  } finally {
    await close();
  }
});

test('no ar (HTTPS atrás do proxy): cookie Secure e SameSite=None, para o front em outro site', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const reg = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { ...WEB, 'X-Forwarded-Proto': 'https' },
      body: JSON.stringify({ ...BODY, email: 'ana.https@paggo.com' }),
    });
    assert.equal(reg.status, 201);
    const { raw } = sessionCookieOf(reg);
    assert.match(raw, /Secure/i);
    assert.match(raw, /SameSite=None/i);
    assert.match(raw, /HttpOnly/i);
  } finally {
    await close();
  }
});
