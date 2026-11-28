import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLocalChatReply, chatActionsFor, type AiContext } from '../src/utils/ai.js';

const ctx: AiContext = {
  plan: 'free',
  monthlyIncome: 2040,
  fixedBillsTotal: 620,
  subscriptionsTotal: 32.8,
  categories: [
    { category: 'Alimentação', monthlyLimit: 500, spent: 466 },
    { category: 'Transporte', monthlyLimit: 150, spent: 80 },
  ],
  piggyBanks: [{ id: '7', goalAmount: 1200, savedAmount: 405, progressPct: 34 }],
  month: { income: 2040, expense: 1967, balance: 73 },
  daysLeftInMonth: 3,
  topExpenses: [
    { category: 'Casa & Moradia', amount: 620 },
    { category: 'Alimentação', amount: 96 },
  ],
  overdueBills: [{ name: 'Conta de luz', amount: 89, status: 'overdue' }],
  market: { usd: 5.56, usdChangePct: -1.6 },
  subscriptions: [
    { name: 'Spotify Universitário', price: 11.9, service: 'spotify', sitePrice: 12.9 },
    { name: 'Netflix com anúncios', price: 20.9, service: 'netflix', sitePrice: 20.9 },
  ],
};

test('"quanto gastei com comida?" → soma real da categoria + alerta de 80%', () => {
  const reply = buildLocalChatReply('quanto gastei com comida?', ctx);
  assert.match(reply, /466/);
  assert.match(reply, /80%/);
});

test('"qual meu maior gasto?" → top do mês real', () => {
  const reply = buildLocalChatReply('qual meu maior gasto?', ctx);
  assert.match(reply, /620/);
});

test('"como está o dólar?" → cotação do Firecrawl no contexto', () => {
  const reply = buildLocalChatReply('como está o dólar hoje?', ctx);
  assert.match(reply, /6|5\.56|R\$ 6|R\$ 5/);
});

test('"spotify subiu?" → compara preço do site com o pago', () => {
  const reply = buildLocalChatReply('o spotify subiu de preço?', ctx);
  assert.match(reply, /subiu|Sim/i);
});

test('"quantos dias faltam no mês?" → cálculo por dia com saldo real', () => {
  const reply = buildLocalChatReply('quanto posso gastar por dia até o fim do mês?', ctx);
  assert.match(reply, /3 dias/);
});

test('boleto vencido usa os dados reais', () => {
  const reply = buildLocalChatReply('tenho boleto vencido?', ctx);
  assert.match(reply, /Conta de luz|89/);
});

test('ações: "quero guardar" → deposit-goal com o id do cofrinho', () => {
  const actions = chatActionsFor('quero guardar dinheiro na meta', ctx);
  assert.deepEqual(actions, [{ type: 'deposit-goal', label: 'Guardar R$ 50 agora', target: '7' }]);
});

test('ações: "gastei no ifood" → log-expense', () => {
  const actions = chatActionsFor('gastei no ifood agora', ctx);
  assert.equal(actions[0].type, 'log-expense');
});

test('ações: pergunta "quanto gastei?" não oferece anotar gasto', () => {
  const actions = chatActionsFor('quanto gastei com comida?', ctx);
  assert.equal(actions.length, 0);
});
