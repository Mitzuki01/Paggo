import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';
import { rateLimit } from '../src/middleware/rateLimit.js';
import { InMemoryUserStore } from '../src/repositories/userRepository.js';
import { currentMonthKey } from '../src/utils/dashboard.js';

async function startTestServer() {
  const store = new InMemoryUserStore();
  const app = createApp(store);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}/api`;
  return {
    store,
    baseUrl,
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}

const REGISTER_BODY = {
  name: 'Maria Conta',
  email: 'maria.conta@paggo.com',
  password: 'SenhaForte123',
  cpf: '529.982.247-25',
  birthDate: '1998-01-20',
  provider: 'email',
};

async function register(baseUrl: string, email = REGISTER_BODY.email) {
  const res = await fetch(`${baseUrl}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...REGISTER_BODY, email }),
  });
  assert.equal(res.status, 201);
  return ((await res.json()) as { token: string }).token;
}

test('month key usa fuso America/Sao_Paulo (não UTC)', () => {
  const key = currentMonthKey(new Date('2025-02-01T01:30:00Z')); // 31/jan 22:30 BRT
  assert.equal(key, '2025-01');
  assert.equal(currentMonthKey(new Date('2025-02-01T04:00:00Z')), '2025-02');
});

test('recuperação de senha: forgot genérico + reset redefine e login antigo falha', async () => {
  const srv = await startTestServer();
  try {
    await register(srv.baseUrl);

    // e-mail inexistente: mesma resposta genérica, sem token
    const ghost = await fetch(`${srv.baseUrl}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'naoexiste@paggo.com' }),
    });
    const ghostBody = (await ghost.json()) as { devResetToken?: string };
    assert.equal(ghost.status, 200);
    assert.equal(ghostBody.devResetToken, undefined);

    const forgot = await fetch(`${srv.baseUrl}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: REGISTER_BODY.email }),
    });
    const { devResetToken } = (await forgot.json()) as { devResetToken?: string };
    assert.ok(devResetToken);

    // token inválido -> 400
    const bad = await fetch(`${srv.baseUrl}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: 'lixo', password: 'NovaSenha123' }),
    });
    assert.equal(bad.status, 400);

    const reset = await fetch(`${srv.baseUrl}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: devResetToken, password: 'NovaSenha123' }),
    });
    assert.equal(reset.status, 200);

    // senha antiga não entra; nova entra
    const oldLogin = await fetch(`${srv.baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: REGISTER_BODY.email, password: REGISTER_BODY.password }),
    });
    assert.equal(oldLogin.status, 401);
    const newLogin = await fetch(`${srv.baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: REGISTER_BODY.email, password: 'NovaSenha123' }),
    });
    assert.equal(newLogin.status, 200);
  } finally {
    await srv.close();
  }
});

test('ticket de redefinição/verificação NÃO vale como sessão (GET /me -> 401)', async () => {
  const srv = await startTestServer();
  try {
    const token = await register(srv.baseUrl, 'maria.ticket@paggo.com');
    const auth = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

    // Ticket de redefinição de senha (15 min) não pode abrir sessão.
    const forgot = await fetch(`${srv.baseUrl}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'maria.ticket@paggo.com' }),
    });
    const { devResetToken } = (await forgot.json()) as { devResetToken?: string };
    assert.ok(devResetToken);
    const meReset = await fetch(`${srv.baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${devResetToken}` },
    });
    assert.equal(meReset.status, 401);

    // Ticket de confirmação de e-mail (24h) também não.
    const send = await fetch(`${srv.baseUrl}/auth/send-verification`, { method: 'POST', headers: auth });
    const { devVerifyToken } = (await send.json()) as { devVerifyToken?: string };
    assert.ok(devVerifyToken);
    const meVerify = await fetch(`${srv.baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${devVerifyToken}` },
    });
    assert.equal(meVerify.status, 401);

    // ...mas os tickets continuam valendo para a finalidade deles.
    const verify = await fetch(`${srv.baseUrl}/auth/verify-email`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ token: devVerifyToken }),
    });
    assert.equal(verify.status, 200);
  } finally {
    await srv.close();
  }
});

test('exclusão de conta: apaga dados, /me falha e re-login é negado', async () => {
  const srv = await startTestServer();
  try {
    const token = await register(srv.baseUrl, 'maria.delete@paggo.com');
    const auth = { Authorization: `Bearer ${token}` };

    // sem auth -> 401
    const noAuth = await fetch(`${srv.baseUrl}/auth/account`, { method: 'DELETE' });
    assert.equal(noAuth.status, 401);

    // grava uma transação para provar que os dados vão junto
    await fetch(`${srv.baseUrl}/transactions`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...auth },
      body: JSON.stringify({
        items: [{ id: 't1', date: '2025-01-10', description: 'Mercado', amount: 100, type: 'despesa', category: 'alimentacao' }],
      }),
    });

    // sem senha -> 401; senha errada -> 401 (não apaga nada)
    const noPass = await fetch(`${srv.baseUrl}/auth/account`, { method: 'DELETE', headers: { 'Content-Type': 'application/json', ...auth } });
    assert.equal(noPass.status, 401);
    const wrongPass = await fetch(`${srv.baseUrl}/auth/account`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', ...auth },
      body: JSON.stringify({ password: 'SenhaErrada1' }),
    });
    assert.equal(wrongPass.status, 401);
    const stillThere = await fetch(`${srv.baseUrl}/auth/me`, { headers: auth });
    assert.equal(stillThere.status, 200);

    const del = await fetch(`${srv.baseUrl}/auth/account`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', ...auth },
      body: JSON.stringify({ password: REGISTER_BODY.password }),
    });
    assert.equal(del.status, 200);

    const me = await fetch(`${srv.baseUrl}/auth/me`, { headers: auth });
    assert.ok([401, 404].includes(me.status));

    const login = await fetch(`${srv.baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'maria.delete@paggo.com', password: REGISTER_BODY.password }),
    });
    assert.equal(login.status, 401);
  } finally {
    await srv.close();
  }
});

test('conta demo compartilhada não pode ser excluída', async () => {
  const { env } = await import('../src/config/env.js');
  const { DEMO_EMAIL } = await import('../src/data/demoSeed.js');
  env.enableDemo = true;
  env.demoPassword = 'segredo-demo-123';
  const srv = await startTestServer();
  try {
    const login = await fetch(`${srv.baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: DEMO_EMAIL, password: 'segredo-demo-123' }),
    });
    assert.equal(login.status, 200);
    const { token } = (await login.json()) as { token: string };
    const del = await fetch(`${srv.baseUrl}/auth/account`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(del.status, 403);
  } finally {
    env.enableDemo = false;
    env.demoPassword = '';
    await srv.close();
  }
});

test('forgot-password: sem NODE_ENV de dev/test o token NUNCA volta na resposta', async () => {
  // Deploy esquecido sem NODE_ENV=production não pode vazar reset de senha.
  const prev = process.env.NODE_ENV;
  delete process.env.NODE_ENV;
  const srv = await startTestServer();
  try {
    await register(srv.baseUrl, 'sem-node-env@paggo.com');
    const forgot = await fetch(`${srv.baseUrl}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'sem-node-env@paggo.com' }),
    });
    const body = (await forgot.json()) as { devResetToken?: string };
    assert.equal(forgot.status, 200);
    assert.equal(body.devResetToken, undefined);
  } finally {
    process.env.NODE_ENV = prev;
    await srv.close();
  }
});

test('rate limit: 11ª requisição retorna 429 quando não está em modo teste', async () => {
  const prev = process.env.NODE_ENV;
  process.env.NODE_ENV = 'development';
  try {
    const limiter = rateLimit({ windowMs: 60_000, max: 10 });
    const req = { ip: '10.0.0.1', baseUrl: '/api/auth', path: '/login' } as Parameters<typeof limiter>[0];
    let lastStatus = 200;
    for (let i = 0; i < 11; i++) {
      const res = {
        status(code: number) {
          lastStatus = code;
          return this;
        },
        json() {},
        set() {
          return this;
        },
      } as unknown as Parameters<typeof limiter>[1];
      limiter(req, res, () => {
        lastStatus = 200;
      });
    }
    assert.equal(lastStatus, 429);
  } finally {
    process.env.NODE_ENV = prev;
  }
});

test('rate limit do login por e-mail+IP: quem erra não trava outros do mesmo IP', async () => {
  const prev = process.env.NODE_ENV;
  process.env.NODE_ENV = 'development';
  try {
    const limiter = rateLimit({
      windowMs: 60_000,
      max: 10,
      key: (req) => String(req.body?.email ?? '').trim().toLowerCase(),
    });
    type Req = Parameters<typeof limiter>[0];
    type Res = Parameters<typeof limiter>[1];
    const run = (ip: string, email: string) => {
      let status = 200;
      const req = { ip, baseUrl: '/api/auth', path: '/login', body: { email } } as unknown as Req;
      const res = {
        status(code: number) { status = code; return this; },
        json() {},
        set() { return this; },
      } as unknown as Res;
      limiter(req, res, () => { status = 200; });
      return status;
    };

    // Mesmo IP (proxy/NAT): 11 erros da ana estouram só o balde dela.
    for (let i = 0; i < 11; i++) run('203.0.113.9', 'ana@paggo.com');
    assert.equal(run('203.0.113.9', 'ana@paggo.com'), 429);

    // Outra pessoa no MESMO IP continua entrando; e a ana por outro IP também.
    assert.equal(run('203.0.113.9', 'bia@paggo.com'), 200);
    assert.equal(run('198.51.100.4', 'ana@paggo.com'), 200);
  } finally {
    process.env.NODE_ENV = prev;
  }
});

test('CPF: checksum inválido é recusado no cadastro', async () => {
  const srv = await startTestServer();
  try {
    const bad = await fetch(`${srv.baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...REGISTER_BODY, email: 'cpf.bad@paggo.com', cpf: '111.111.111-11' }),
    });
    assert.equal(bad.status, 400);
  } finally {
    await srv.close();
  }
});

test('logout revoga o token: /me passa a responder 401', async () => {
  const srv = await startTestServer();
  try {
    const token = await register(srv.baseUrl, 'maria.logout@paggo.com');
    const auth = { Authorization: `Bearer ${token}` };
    assert.equal((await fetch(`${srv.baseUrl}/auth/me`, { headers: auth })).status, 200);
    assert.equal((await fetch(`${srv.baseUrl}/auth/logout`, { method: 'POST', headers: auth })).status, 200);
    assert.equal((await fetch(`${srv.baseUrl}/auth/me`, { headers: auth })).status, 401);
  } finally {
    await srv.close();
  }
});

test('boleto pago no mês aparece como "Pago" no GET /bills', async () => {
  const srv = await startTestServer();
  try {
    const token = await register(srv.baseUrl, 'maria.bills@paggo.com');
    const auth = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const month = currentMonthKey();
    const save = await fetch(`${srv.baseUrl}/onboarding`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({
        salary: 3000,
        fixedBills: [{ id: 'b1', title: 'Luz', value: 150, dueDay: 5, category: 'casa', status: 'Pendente', paidMonth: month }],
      }),
    });
    assert.equal(save.status, 200);
    const bills = await fetch(`${srv.baseUrl}/bills`, { headers: auth });
    const { items } = (await bills.json()) as { items: { code: string; label: string }[] };
    assert.equal(items[0].code, 'paid');
    assert.equal(items[0].label, 'Pago');
  } finally {
    await srv.close();
  }
});

test('verificação de e-mail: ticket confirma e /me reflete emailVerified', async () => {
  const srv = await startTestServer();
  try {
    const token = await register(srv.baseUrl, 'maria.verify@paggo.com');
    const auth = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

    const me1 = await fetch(`${srv.baseUrl}/auth/me`, { headers: auth });
    const user1 = (await me1.json()) as { user?: { emailVerified?: boolean } };
    assert.equal(user1.user?.emailVerified, false);

    const send = await fetch(`${srv.baseUrl}/auth/send-verification`, { method: 'POST', headers: auth });
    const { devVerifyToken } = (await send.json()) as { devVerifyToken?: string };
    assert.ok(devVerifyToken);

    const verify = await fetch(`${srv.baseUrl}/auth/verify-email`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ token: devVerifyToken }),
    });
    assert.equal(verify.status, 200);

    const me2 = await fetch(`${srv.baseUrl}/auth/me`, { headers: auth });
    const user2 = (await me2.json()) as { user?: { emailVerified?: boolean } };
    assert.equal(user2.user?.emailVerified, true);
  } finally {
    await srv.close();
  }
});

test('transações: data inválida -> 400 (não 500), teto de valor, paginação e CSV', async () => {
  const srv = await startTestServer();
  try {
    const token = await register(srv.baseUrl, 'maria.tx@paggo.com');
    const auth = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    const post = (body: unknown) =>
      fetch(`${srv.baseUrl}/transactions`, { method: 'POST', headers: auth, body: JSON.stringify(body) });

    // data que passava no regex mas não existe -> 400
    assert.equal((await post({ kind: 'despesa', amount: 10, date: '2026-13-99', description: 'x' })).status, 400);
    // valor acima do teto -> 400
    assert.equal((await post({ kind: 'despesa', amount: 1e15, date: '2026-01-10', description: 'x' })).status, 400);

    // ID do cliente: criação com id próprio mantém o id (estável, sem replace-all)
    const mine = await post({ id: 'tx_cli_1', kind: 'despesa', amount: 42.5, date: '2026-01-10', description: 'Mercado' });
    assert.equal(mine.status, 201);
    const { item } = (await mine.json()) as { item: { id: string } };
    assert.equal(item.id, 'tx_cli_1');
    // reenvio do mesmo id = upsert idempotente (retry seguro)
    const again = await post({ id: 'tx_cli_1', kind: 'despesa', amount: 42.5, date: '2026-01-10', description: 'Mercado' });
    assert.equal(again.status, 201);
    const list = (await (await fetch(`${srv.baseUrl}/transactions`, { headers: auth })).json()) as { items: unknown[] };
    assert.equal(list.items.length, 1);

    // paginação: limit+offset com total
    const page = (await (
      await fetch(`${srv.baseUrl}/transactions?limit=1&offset=0`, { headers: auth })
    ).json()) as { items: unknown[]; total: number };
    assert.equal(page.items.length, 1);
    assert.equal(page.total, 1);

    // export CSV: cabeçalho + linha
    const csv = await fetch(`${srv.baseUrl}/transactions/export`, { headers: auth });
    const text = await csv.text();
    assert.match(csv.headers.get('content-type') ?? '', /csv/);
    assert.ok(text.includes('Mercado'));
  } finally {
    await srv.close();
  }
});
