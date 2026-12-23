import test from 'node:test';
import assert from 'node:assert/strict';
import { loadEnv } from '../src/config/env.js';

const PROD_SECRETS = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://user:pass@db.exemplo.com:5432/paggo',
  JWT_SECRET: 'segredo-jwt-de-producao-com-mais-de-32-chars',
  LGPD_ENCRYPTION_KEY: 'chave-lgpd-de-producao-com-mais-de-32-chars',
  LGPD_HASH_SECRET: 'hash-lgpd-de-producao-com-mais-de-32-chars',
  CORS_ORIGIN: 'https://paggo.exemplo.com',
  SMTP_URL: 'smtps://user:pass@smtp.exemplo.com',
  APP_URL: 'https://paggo.exemplo.com',
};

test('produção: falha sem segredos e lista todos os problemas', () => {
  assert.throws(
    () => loadEnv({ NODE_ENV: 'production' }),
    (err: Error) => {
      for (const key of ['DATABASE_URL', 'JWT_SECRET', 'LGPD_ENCRYPTION_KEY', 'LGPD_HASH_SECRET', 'CORS_ORIGIN']) {
        assert.ok(err.message.includes(key), `mensagem deveria citar ${key}`);
      }
      return true;
    },
  );
});

test('produção: rejeita defaults de dev, segredos curtos e CORS curinga', () => {
  // Segredos curtos
  assert.throws(
    () => loadEnv({ ...PROD_SECRETS, JWT_SECRET: 'curto' }),
    /JWT_SECRET precisa ter pelo menos 32 caracteres/,
  );

  // Valor igual ao default de desenvolvimento
  assert.throws(
    () => loadEnv({ ...PROD_SECRETS, JWT_SECRET: 'paggo-dev-jwt-secret-change-in-prod' }),
    /JWT_SECRET está igual ao valor de desenvolvimento/,
  );
  assert.throws(
    () => loadEnv({ ...PROD_SECRETS, DATABASE_URL: 'postgresql://paggo:paggo_dev_password@localhost:5432/paggo?schema=public' }),
    /DATABASE_URL está igual ao valor de desenvolvimento/,
  );

  // Curinga no CORS
  assert.throws(() => loadEnv({ ...PROD_SECRETS, CORS_ORIGIN: '*' }), /CORS_ORIGIN não aceita curinga/);
});

test('produção: passa com segredos fortes e CORS explícito', () => {
  const config = loadEnv(PROD_SECRETS);
  assert.equal(config.jwtSecret, PROD_SECRETS.JWT_SECRET);
  assert.equal(config.corsOrigin, PROD_SECRETS.CORS_ORIGIN);
});

test('desenvolvimento: usa defaults e avisa no log', () => {
  const warnings: string[] = [];
  const original = console.warn;
  console.warn = (msg: unknown) => warnings.push(String(msg));
  try {
    const config = loadEnv({});
    assert.equal(config.jwtSecret, 'paggo-dev-jwt-secret-change-in-prod');
    assert.equal(config.port, 3001);
    assert.equal(warnings.length, 1);
    assert.ok(warnings[0].includes('valores padrão de desenvolvimento'));
  } finally {
    console.warn = original;
  }
});
