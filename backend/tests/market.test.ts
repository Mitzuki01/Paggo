import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';
import { InMemoryUserStore } from '../src/repositories/userRepository.js';
import { InMemoryTransactionStore } from '../src/repositories/transactionRepository.js';
import { env } from '../src/config/env.js';
import { clearFirecrawlCache, getCurrencyQuotes } from '../src/utils/firecrawl.js';

async function startTestServer() {
  const app = createApp(new InMemoryUserStore(), new InMemoryTransactionStore());
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}/api`,
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}

const realFetch = globalThis.fetch;
const realKey = env.firecrawlApiKey;

function stubFirecrawl(markdown: string | null) {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).includes('api.firecrawl.dev')) {
      if (markdown === null) return new Response('erro', { status: 500 });
      return new Response(JSON.stringify({ success: true, data: { markdown } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return realFetch(input, init);
  }) as typeof fetch;
}

test.after(() => {
  globalThis.fetch = realFetch;
  env.firecrawlApiKey = realKey;
  clearFirecrawlCache();
});

test('sem FIRECRAWL_API_KEY, getCurrencyQuotes cai no fallback local', async () => {
  env.firecrawlApiKey = '';
  clearFirecrawlCache();
  const res = await getCurrencyQuotes();
  assert.equal(res.source, 'local');
  assert.equal(res.quotes.length, 3);
  assert.ok(res.quotes[0].price > 0);
});

test('Firecrawl falhando ou com markdown inválido também cai no fallback local', async () => {
  env.firecrawlApiKey = 'fc-teste';
  stubFirecrawl(null); // API responde 500
  clearFirecrawlCache();
  assert.equal((await getCurrencyQuotes()).source, 'local');

  stubFirecrawl('página sem nenhuma cotação parseável');
  clearFirecrawlCache();
  assert.equal((await getCurrencyQuotes()).source, 'local');
});

test('markdown do Google Finance vira cotações USD/EUR/GBP com source firecrawl', async () => {
  env.firecrawlApiKey = 'fc-teste';
  stubFirecrawl(
    'USD / BRL\nDólar\n5.5591\n-1.64%\nEUR / BRL\nEuro\n6.0864\n-1.83%\nGBP / BRL\nLibra\n7.2833\n-1.68%',
  );
  clearFirecrawlCache();
  const res = await getCurrencyQuotes();
  assert.equal(res.source, 'firecrawl');
  assert.equal(res.quotes.length, 3);
  assert.deepEqual(
    res.quotes.map((q) => [q.code, q.price, q.changePct]),
    [
      ['USD', 5.5591, -1.64],
      ['EUR', 6.0864, -1.83],
      ['GBP', 7.2833, -1.68],
    ],
  );
});

test('GET /market/quotes exige login e devolve quotes + source + updatedAt', async () => {
  env.firecrawlApiKey = 'fc-teste';
  stubFirecrawl('USD / BRL\nDólar\n5.10\n-0.50%');
  clearFirecrawlCache();

  const { baseUrl, close } = await startTestServer();
  try {
    assert.equal((await fetch(`${baseUrl}/market/quotes`)).status, 401);

    const reg = await fetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Mercado Teste',
        email: 'mercado@paggo.com',
        password: 'SenhaForte123',
        cpf: '390.533.447-05',
        birthDate: '2003-04-12',
        provider: 'email',
      }),
    });
    assert.equal(reg.status, 201);
    const { token } = (await reg.json()) as { token: string };

    const res = await fetch(`${baseUrl}/market/quotes`, { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { quotes: unknown[]; source: string; updatedAt: string };
    assert.ok(Array.isArray(body.quotes) && body.quotes.length >= 1);
    assert.ok(['firecrawl', 'local'].includes(body.source));
    assert.ok(body.updatedAt);
  } finally {
    await close();
  }
});

test('assinaturas sem chave: fallback local com planos por serviço', async () => {
  const { getSubscriptionPrices } = await import('../src/utils/firecrawl.js');
  env.firecrawlApiKey = '';
  clearFirecrawlCache();
  const res = await getSubscriptionPrices();
  const spotify = res.services.find((s) => s.service === 'spotify');
  assert.ok(spotify);
  assert.equal(spotify.source, 'local');
  assert.ok(spotify.plans.some((p) => p.name === 'Universitário' && p.price > 0));
});

test('assinaturas: parse do markdown do Spotify e fallback por serviço', async () => {
  const { getSubscriptionPrices } = await import('../src/utils/firecrawl.js');
  env.firecrawlApiKey = 'fc-teste';
  stubFirecrawl('Plano Universitário R$ 12,90/mês. Plano Individual R$ 23,90/mês. Família R$ 40,90/mês.');
  clearFirecrawlCache();
  const res = await getSubscriptionPrices();
  const spotify = res.services.find((s) => s.service === 'spotify');
  assert.ok(spotify);
  assert.equal(spotify.source, 'firecrawl');
  assert.deepEqual(
    spotify.plans.find((p) => p.name === 'Universitário'),
    { name: 'Universitário', price: 12.9 },
  );
  // Netflix e Prime não estão nesse markdown → caem no fallback local por serviço
  assert.equal(res.services.find((s) => s.service === 'netflix')?.source, 'local');
});

test('notícias sem chave: fallback em dicas educativas', async () => {
  const { getFinancialNews } = await import('../src/utils/firecrawl.js');
  env.firecrawlApiKey = '';
  clearFirecrawlCache();
  const res = await getFinancialNews();
  assert.equal(res.source, 'local');
  assert.ok(res.items.every((i) => i.kind === 'dica'));
});

test('notícias: parse de manchetes, ignora imagens e exige mínimo de 3', async () => {
  const { getFinancialNews } = await import('../src/utils/firecrawl.js');
  env.firecrawlApiKey = 'fc-teste';
  stubFirecrawl(
    '![Foto de capa da reportagem](https://ex.com/foto.jpg)\n' +
      '[Ibovespa fecha em alta com alívio no exterior](https://ex.com/a)\n' +
      '[Banco Central mantém Selic e mercado reage](https://ex.com/b)\n' +
      '[Dólar recua para R$ 5,55 com fluxo estrangeiro](https://ex.com/c)',
  );
  clearFirecrawlCache();
  const res = await getFinancialNews();
  assert.equal(res.source, 'firecrawl');
  assert.equal(res.items.length, 3);
  assert.ok(res.items.every((i) => i.kind === 'noticia' && i.url && !i.url.endsWith('.jpg')));

  stubFirecrawl('página só com [links curtos](https://ex.com)');
  clearFirecrawlCache();
  assert.equal((await getFinancialNews()).source, 'local');
});

test('comerciante: sanitiza o extrato e sugere categoria; 404 sem resultado', async () => {
  const { enrichMerchant, sanitizeMerchantQuery } = await import('../src/utils/firecrawl.js');
  assert.equal(sanitizeMerchantQuery('IFOOD*1234'), 'ifood');
  assert.equal(sanitizeMerchantQuery('PGTO *UBER TRIP 88'), 'uber trip');

  env.firecrawlApiKey = '';
  clearFirecrawlCache();
  assert.equal(await enrichMerchant('IFOOD*1234'), null); // sem chave → null, sem erro

  env.firecrawlApiKey = 'fc-teste';
  stubFirecrawl('---SEARCH---'); // marcador: este stub só responde scrape
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).includes('api.firecrawl.dev/v1/search')) {
      return new Response(
        JSON.stringify({
          success: true,
          data: [{ url: 'https://www.ifood.com.br/', title: 'iFood', description: 'delivery de comida' }],
        }),
        { status: 200 },
      );
    }
    if (String(input).includes('api.firecrawl.dev')) return new Response('{}', { status: 500 });
    return realFetch(input, init);
  }) as typeof fetch;
  clearFirecrawlCache();
  const info = await enrichMerchant('IFOOD*1234');
  assert.ok(info);
  assert.equal(info.name, 'iFood');
  assert.equal(info.suggestedCategory, 'alimentacao');
});
