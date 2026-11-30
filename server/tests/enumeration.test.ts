import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';
import { InMemoryUserStore } from '../src/repositories/userRepository.js';
import { REGISTER_CONFLICT_MESSAGE } from '../src/routes/auth.js';

/** Ninguém de fora consegue descobrir se um e-mail ou CPF tem conta no Paggo. */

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

const BODY = {
  name: 'Bia Enumeração',
  email: 'bia@paggo.com',
  password: 'SenhaForte123',
  cpf: '529.982.247-25',
  birthDate: '1985-07-01',
  provider: 'email',
};

const register = (baseUrl: string, body: object) =>
  fetch(`${baseUrl}/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('as rotas que diziam "tem conta / não tem" não existem mais', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const email = await fetch(`${baseUrl}/auth/check-email?email=bia@paggo.com`);
    const cpf = await fetch(`${baseUrl}/auth/check-cpf?cpf=52998224725`);
    // Caem na proteção geral da API (401/404): nenhuma resposta diz "registered"
    for (const res of [email, cpf]) {
      assert.notEqual(res.status, 200);
      assert.ok(!(await res.text()).includes('registered'));
    }
  } finally {
    await close();
  }
});

test('cadastro repetido: e-mail usado e CPF usado dão exatamente a mesma resposta', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    assert.equal((await register(baseUrl, BODY)).status, 201);

    // Mesmo e-mail, CPF novo (outro CPF válido)
    const sameEmail = await register(baseUrl, { ...BODY, cpf: '111.444.777-35' });
    // E-mail novo, mesmo CPF
    const sameCpf = await register(baseUrl, { ...BODY, email: 'outra.bia@paggo.com' });

    assert.equal(sameEmail.status, 409);
    assert.equal(sameCpf.status, 409);
    const a = (await sameEmail.json()) as { error: string };
    const b = (await sameCpf.json()) as { error: string };
    assert.equal(a.error, REGISTER_CONFLICT_MESSAGE);
    assert.deepEqual(a, b);
  } finally {
    await close();
  }
});
