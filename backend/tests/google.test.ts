import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { InMemoryUserStore } from '../src/repositories/userRepository.js';

const GOOGLE_CLIENT_ID = 'paggo-client-id-test';

async function startTestServer() {
  const store = new InMemoryUserStore();
  const app = createApp(store);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}/api`,
    store,
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}

const post = (baseUrl: string, path: string, body: unknown) =>
  fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

/** Respostas simuladas para os endpoints de tokeninfo/userinfo do Google. */
function stubGoogleFetch(routes: Record<string, { status?: number; body: unknown }>) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    for (const [match, fake] of Object.entries(routes)) {
      if (url.includes(match)) {
        return new Response(JSON.stringify(fake.body), {
          status: fake.status ?? 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }
    return original(input, init);
  }) as typeof fetch;
  return () => {
    globalThis.fetch = original;
  };
}

test('mock do Google desligado por padrão e nunca em produção', async () => {
  const srv = await startTestServer();
  const prevEnv = { ...process.env };
  try {
    delete process.env.ALLOW_GOOGLE_MOCK;
    const off = await post(srv.baseUrl, '/auth/google', {
      mockProfile: { name: 'X', email: 'x@gmail.com' },
    });
    assert.equal(off.status, 400);

    // Mesmo com a flag ligada, NODE_ENV=production bloqueia o mock
    process.env.ALLOW_GOOGLE_MOCK = 'true';
    process.env.NODE_ENV = 'production';
    const prod = await post(srv.baseUrl, '/auth/google', {
      mockProfile: { name: 'X', email: 'x@gmail.com' },
    });
    assert.equal(prod.status, 400);
  } finally {
    Object.assign(process.env, prevEnv);
    delete process.env.NODE_ENV;
    await srv.close();
  }
});

test('ID token de outro client_id e e-mail não verificado são recusados', async () => {
  env.googleClientId = GOOGLE_CLIENT_ID;
  const srv = await startTestServer();
  const restore = stubGoogleFetch({
    tokeninfo: {
      body: {
        aud: 'outro-client-id',
        sub: 'g-1',
        email: 'julia@gmail.com',
        email_verified: 'true',
      },
    },
  });
  try {
    const wrongAud = await post(srv.baseUrl, '/auth/google', { idToken: 'jwt-de-outro-app' });
    assert.equal(wrongAud.status, 401);
  } finally {
    restore();
  }

  const restore2 = stubGoogleFetch({
    tokeninfo: {
      body: {
        aud: GOOGLE_CLIENT_ID,
        sub: 'g-1',
        email: 'julia@gmail.com',
        email_verified: 'false',
      },
    },
  });
  try {
    const unverified = await post(srv.baseUrl, '/auth/google', { idToken: 'jwt-email-nao-verificado' });
    assert.equal(unverified.status, 401);
  } finally {
    restore2();
    await srv.close();
    env.googleClientId = '';
  }
});

test('cadastro Google só vale com o ticket emitido por /auth/google', async () => {
  env.googleClientId = GOOGLE_CLIENT_ID;
  const srv = await startTestServer();
  const restore = stubGoogleFetch({
    tokeninfo: {
      body: {
        aud: GOOGLE_CLIENT_ID,
        sub: 'google-sub-123',
        email: 'julia.paggo@gmail.com',
        email_verified: 'true',
        name: 'Júlia Mendes',
      },
    },
  });
  try {
    // 1. Registro Google sem ticket: recusado
    const noTicket = await post(srv.baseUrl, '/auth/register', {
      name: 'Qualquer Nome',
      email: 'email@forjado.com',
      cpf: '52998224725',
      birthDate: '2003-04-12',
      provider: 'google',
      googleSub: 'sub-forjado',
    });
    assert.equal(noTicket.status, 400);

    // 2. Login Google novo → needsSignup + ticket assinado pelo servidor
    const google = await post(srv.baseUrl, '/auth/google', { idToken: 'id-token-valido' });
    assert.equal(google.status, 200);
    const gBody = (await google.json()) as {
      needsSignup: boolean;
      signupToken: string;
      profile: { email: string };
    };
    assert.equal(gBody.needsSignup, true);
    assert.ok(gBody.signupToken);

    // 3. Cadastro com o ticket: mesmo que o cliente tente trocar e-mail/nome,
    //    a conta sai com os dados verificados do ticket
    const reg = await post(srv.baseUrl, '/auth/register', {
      name: 'Nome Forjado',
      email: 'forjado@outro.com',
      cpf: '52998224725',
      birthDate: '2003-04-12',
      provider: 'google',
      signupToken: gBody.signupToken,
    });
    assert.equal(reg.status, 201);
    const regBody = (await reg.json()) as { user: { email: string; name: string } };
    assert.equal(regBody.user.email, 'julia.paggo@gmail.com');
    assert.equal(regBody.user.name, 'Júlia Mendes');
  } finally {
    restore();
    await srv.close();
    env.googleClientId = '';
  }
});
