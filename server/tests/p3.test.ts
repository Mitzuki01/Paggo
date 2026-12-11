import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';
import { InMemoryUserStore } from '../src/repositories/userRepository.js';
import { InMemoryTransactionStore } from '../src/repositories/transactionRepository.js';
import { parseOfx, parseCsv, parseStatement } from '../src/utils/statementImport.js';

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

const REGISTER_BODY = {
  name: 'Teste P3',
  email: 'p3@paggo.com',
  password: 'SenhaForte123',
  cpf: '529.982.247-25',
  birthDate: '1995-05-10',
  termsAccepted: true,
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

// ---------- parser ----------

test('parseOfx: extrai lançamentos débito/crédito com data ISO', () => {
  const ofx = `OFXHEADER:100
<BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20250110120000[-3:BRT]<TRNAMT>-45.90<MEMO>IFOOD
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20250105120000<TRNAMT>3200.00<NAME>SALARIO EMPRESA
</BANKTRANLIST>`;
  const items = parseOfx(ofx);
  assert.equal(items.length, 2);
  assert.equal(items[0]!.kind, 'despesa');
  assert.equal(items[0]!.amount, 45.9);
  assert.equal(items[0]!.date, '2025-01-10');
  assert.equal(items[0]!.description, 'IFOOD');
  assert.ok(items[0]!.externalId.length > 0); // hash do bloco (sem FITID)
  assert.equal(items[1]!.kind, 'receita');
  assert.equal(items[1]!.date, '2025-01-05');
});

test('parseCsv: formatos BR e ISO, valores negativos = despesa', () => {
  const csv = `data;descricao;valor
10/01/2025;Mercado;-1.234,56
2025-01-12,Freela,2500.00
linha lixo sem colunas`;
  const items = parseCsv(csv);
  assert.equal(items.length, 2);
  assert.equal(items[0]!.kind, 'despesa');
  assert.equal(items[0]!.amount, 1234.56);
  assert.equal(items[0]!.date, '2025-01-10');
  assert.equal(items[0]!.description, 'Mercado');
  assert.ok(items[0]!.externalId.length > 0);
  assert.equal(items[1]!.kind, 'receita');
  assert.equal(items[1]!.amount, 2500);
});

test('parseStatement: detecta OFX pelo conteúdo, ignora lixo', () => {
  assert.equal(parseStatement('<STMTTRN><TRNAMT>-10<DTPOSTED>20250101<MEMO>X').length, 1);
  assert.equal(parseStatement('nada aqui').length, 0);
});

// ---------- import endpoint ----------

test('import: CSV vira transações do usuário; conteúdo vazio = 422', async () => {
  const srv = await startTestServer();
  try {
    const token = await register(srv.baseUrl);
    const auth = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

    const empty = await fetch(`${srv.baseUrl}/transactions/import`, {
      method: 'POST', headers: auth, body: JSON.stringify({ content: 'lixo qualquer' }),
    });
    assert.equal(empty.status, 422);

    const res = await fetch(`${srv.baseUrl}/transactions/import`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ content: 'data;descricao;valor\n05/01/2025;Padaria;-12,50\n06/01/2025;Salario;3000,00' }),
    });
    assert.equal(res.status, 201);
    const body = (await res.json()) as { imported: number; items: { description: string }[] };
    assert.equal(body.imported, 2);
    assert.equal(body.items[0]!.description, 'Padaria');

    const list = (await (await fetch(`${srv.baseUrl}/transactions`, { headers: auth })).json()) as { items: unknown[] };
    assert.equal(list.items.length, 2);
  } finally {
    await srv.close();
  }
});

// ---------- multi-contas ----------

test('accounts: lista conta principal e cria poupança; tipo inválido = 400', async () => {
  const srv = await startTestServer();
  try {
    const token = await register(srv.baseUrl, 'p3.acc@paggo.com');
    const auth = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

    const list = (await (await fetch(`${srv.baseUrl}/accounts`, { headers: auth })).json()) as { items: { name: string }[] };
    assert.ok(Array.isArray(list.items));
    assert.ok(list.items.length >= 1); // conta principal padrão

    const bad = await fetch(`${srv.baseUrl}/accounts`, {
      method: 'POST', headers: auth, body: JSON.stringify({ name: 'X', type: 'checking' }),
    });
    assert.equal(bad.status, 400); // nome curto demais

    const created = await fetch(`${srv.baseUrl}/accounts`, {
      method: 'POST', headers: auth, body: JSON.stringify({ name: 'Poupança', type: 'savings' }),
    });
    assert.equal(created.status, 201);
    const acc = (await created.json()) as { item: { id: string } };

    // transação na conta nova
    const tx = await fetch(`${srv.baseUrl}/transactions`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ date: '2025-01-10', description: 'Reserva', amount: 200, kind: 'despesa', category: 'outros', method: 'deposito', accountId: acc.item.id }),
    });
    assert.equal(tx.status, 201);
    assert.equal(((await tx.json()) as { item: { accountId: string } }).item.accountId, acc.item.id);
  } finally {
    await srv.close();
  }
});

// ---------- recorrência ----------

test('recorrência: materializa o mês seguinte uma única vez (idempotente)', async () => {
  const srv = await startTestServer();
  try {
    const token = await register(srv.baseUrl, 'p3.rec@paggo.com');
    const auth = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

    // conta fixa de um mês atrás, marcada como recorrente
    const past = new Date();
    past.setMonth(past.getMonth() - 1);
    const date = past.toISOString().slice(0, 10);
    const res = await fetch(`${srv.baseUrl}/transactions`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ date, description: 'Aluguel', amount: 1200, kind: 'despesa', category: 'moradia', method: 'deposito', recurring: true }),
    });
    assert.equal(res.status, 201);

    // listar o mês atual materializa a cópia
    const month = new Date().toISOString().slice(0, 7);
    const list1 = (await (await fetch(`${srv.baseUrl}/transactions?month=${month}`, { headers: auth })).json()) as { items: { description: string; recurring: boolean }[] };
    const alugueis1 = list1.items.filter((t) => t.description === 'Aluguel');
    assert.equal(alugueis1.length, 1);
    assert.equal(alugueis1[0]!.recurring, false); // a cópia do mês não é template

    // segunda listagem não duplica
    const list2 = (await (await fetch(`${srv.baseUrl}/transactions?month=${month}`, { headers: auth })).json()) as { items: { description: string }[] };
    assert.equal(list2.items.filter((t) => t.description === 'Aluguel').length, 1);

    // template original continua recorrente
    const all = (await (await fetch(`${srv.baseUrl}/transactions`, { headers: auth })).json()) as { items: { description: string; recurring: boolean }[] };
    assert.ok(all.items.some((t) => t.description === 'Aluguel' && t.recurring));
  } finally {
    await srv.close();
  }
});

test('import é idempotente: reimportar o mesmo extrato pula duplicatas', async () => {
  const srv = await startTestServer();
  try {
    const token = await register(srv.baseUrl, 'p3.dedup@paggo.com');
    const auth = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
    const body = JSON.stringify({ content: 'data;descricao;valor\n05/01/2025;Padaria;-12,50\n06/01/2025;Salario;3000,00' });

    const first = (await (await fetch(`${srv.baseUrl}/transactions/import`, { method: 'POST', headers: auth, body })).json()) as { imported: number; skipped: number };
    assert.equal(first.imported, 2);

    const second = (await (await fetch(`${srv.baseUrl}/transactions/import`, { method: 'POST', headers: auth, body })).json()) as { imported: number; skipped: number };
    assert.equal(second.imported, 0);
    assert.equal(second.skipped, 2);

    const list = (await (await fetch(`${srv.baseUrl}/transactions`, { headers: auth })).json()) as { items: unknown[] };
    assert.equal(list.items.length, 2);
  } finally {
    await srv.close();
  }
});

test('data futura é rejeitada com 400', async () => {
  const srv = await startTestServer();
  try {
    const token = await register(srv.baseUrl, 'p3.fut@paggo.com');
    const auth = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
    const res = await fetch(`${srv.baseUrl}/transactions`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ date: '2099-12-31', description: 'Futura', amount: 10, kind: 'despesa', category: 'outros', method: 'pix' }),
    });
    assert.equal(res.status, 400);
  } finally {
    await srv.close();
  }
});

test('recorrência preenche meses pulados (template set → abrir dez cobre out e nov)', async () => {
  const srv = await startTestServer();
  try {
    const token = await register(srv.baseUrl, 'p3.gap@paggo.com');
    const auth = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
    await fetch(`${srv.baseUrl}/transactions`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ date: '2025-09-05', description: 'Aluguel', amount: 1200, kind: 'despesa', category: 'moradia', method: 'deposito', recurring: true }),
    });
    // Abre direto dezembro: materialização cobre out, nov e dez.
    await fetch(`${srv.baseUrl}/transactions?month=2025-12`, { headers: auth });
    for (const mo of ['2025-10', '2025-11', '2025-12']) {
      const l = (await (await fetch(`${srv.baseUrl}/transactions?month=${mo}`, { headers: auth })).json()) as { items: { description: string }[] };
      assert.equal(l.items.filter((t) => t.description === 'Aluguel').length, 1, `faltou em ${mo}`);
    }
  } finally {
    await srv.close();
  }
});

test('cópia recorrente com data futura: cria, edita e sincroniza em lote sem erro', async () => {
  const srv = await startTestServer();
  try {
    const token = await register(srv.baseUrl, 'p3.copy@paggo.com');
    const auth = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
    const future = new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10);

    // POST com originId = a cópia que o materializador cria para o mês corrente
    // (lançamento do dia 28 visto no dia 20, por exemplo) — data futura é válida aqui.
    const created = await fetch(`${srv.baseUrl}/transactions`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ date: future, description: 'Conta que vence depois', amount: 10, kind: 'despesa', category: 'casa', method: 'pix', originId: 'tpl_1' }),
    });
    assert.equal(created.status, 201);
    const { item } = (await created.json()) as { item: { id: string } };

    // Edição sem reenviar originId: o servidor herda do registro → 200 (antes era 400).
    const edited = await fetch(`${srv.baseUrl}/transactions/${item.id}`, {
      method: 'PUT',
      headers: auth,
      body: JSON.stringify({ date: future, description: 'Conta editada', amount: 12, kind: 'despesa', category: 'casa', method: 'pix' }),
    });
    assert.equal(edited.status, 200);

    // Reenvio da lista inteira (PUT /transactions) com a cópia futura não pode falhar —
    // era isso que quebrava a sincronização depois da primeira carga.
    const bulk = await fetch(`${srv.baseUrl}/transactions`, {
      method: 'PUT',
      headers: auth,
      body: JSON.stringify({
        items: [{ date: future, description: 'Conta editada', amount: 12, kind: 'despesa', category: 'casa', method: 'pix', id: item.id, originId: 'tpl_1' }],
      }),
    });
    assert.equal(bulk.status, 200);

    // Lançamento comum com data futura continua proibido.
    const plain = await fetch(`${srv.baseUrl}/transactions`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ date: future, description: 'Futura', amount: 10, kind: 'despesa', category: 'outros', method: 'pix' }),
    });
    assert.equal(plain.status, 400);
  } finally {
    await srv.close();
  }
});

// ---------- sincronização em lote (merge, nunca destrutivo) ----------

test('PUT /transactions mescla: lista parcial ou vazia não apaga o histórico', async () => {
  const srv = await startTestServer();
  try {
    const token = await register(srv.baseUrl, 'p3.sync@paggo.com');
    const auth = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
    const put = (items: unknown[]) =>
      fetch(`${srv.baseUrl}/transactions`, { method: 'PUT', headers: auth, body: JSON.stringify({ items }) });
    const list = () =>
      fetch(`${srv.baseUrl}/transactions`, { headers: auth }).then((r) => r.json()) as Promise<{ items: { id: string; description: string; amount: number }[] }>;

    // Primeira sincronização: sobe 2 lançamentos com ids do cliente.
    const first = await put([
      { id: 'tx_a', kind: 'receita', amount: 3000, date: '2025-01-05', description: 'Salário', category: 'salario', method: 'deposito' },
      { id: 'tx_b', kind: 'despesa', amount: 120, date: '2025-01-06', description: 'Mercado', category: 'alimentacao', method: 'debito' },
    ]);
    assert.equal(first.status, 200);
    assert.equal((await list()).items.length, 2);

    // Segundo "navegador" manda uma lista parcial: tx_a NÃO pode sumir; tx_b é atualizado.
    const partial = await put([
      { id: 'tx_b', kind: 'despesa', amount: 150, date: '2025-01-06', description: 'Mercado atacarejo', category: 'alimentacao', method: 'debito' },
    ]);
    assert.equal(partial.status, 200);
    const afterPartial = await list();
    assert.equal(afterPartial.items.length, 2);
    assert.ok(afterPartial.items.some((t) => t.id === 'tx_a'));
    assert.equal(afterPartial.items.find((t) => t.id === 'tx_b')?.amount, 150);

    // Lista vazia (cache zerado no outro dispositivo) também não pode apagar nada.
    const empty = await put([]);
    assert.equal(empty.status, 200);
    assert.equal((await list()).items.length, 2);
  } finally {
    await srv.close();
  }
});
