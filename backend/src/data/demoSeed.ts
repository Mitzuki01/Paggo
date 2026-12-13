import type { UserFinancialProfile } from '../types/domain.js';

export interface DemoTransactionSeed {
  kind: 'receita' | 'despesa';
  amount: number;
  day: number;
  description: string;
  categorySlug: string | null;
  method: 'pix' | 'debito' | 'credito' | 'dinheiro' | 'boleto' | 'deposito';
  impulse: boolean;
}

export const DEMO_USER_ID = 'demo_user_01';
export const DEMO_EMAIL = 'demo@consumiq.com';
export const DEMO_ALIAS_EMAIL = 'teste@paggo.com';
// A senha demo NÃO fica no código: vem da env DEMO_PASSWORD (backend/src/config/env.ts).

/**
 * A conta demo conta a história da Júlia (banca): salário de R$ 1.800,
 * delivery estourando o teto de alimentação e a meta "Viagem de outubro".
 */
/**
 * Boletos da Júlia com vencimento RELATIVO a hoje, para a banca ver sempre a mesma cena em
 * qualquer dia: aluguel e celular já pagos, luz "vencido há 2 dias", faculdade "vence em 3 dias".
 */
export function demoFixedBills(today = new Date()): UserFinancialProfile['fixedBills'] {
  const day = today.getDate();
  const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const clamp = (d: number) => Math.min(Math.max(d, 1), lastDay);
  return [
    { id: '1', title: 'Mensalidade da faculdade', value: 380, dueDay: clamp(day + 3), category: 'educacao', status: 'Pendente' },
    { id: '2', title: 'Kitnet (aluguel)', value: 620, dueDay: 5, category: 'casa', status: 'Pendente', paidMonth: month },
    { id: '3', title: 'Conta de luz', value: 89.4, dueDay: clamp(day - 2), category: 'casa', status: 'Vencido' },
    { id: '4', title: 'Celular pós-pago', value: 49.9, dueDay: 1, category: 'casa', status: 'Pendente', paidMonth: month },
  ];
}

/** "aaaa-10" do próximo outubro (ou deste, se ainda estivermos antes/em outubro). */
function nextOctober(today = new Date()) {
  return `${today.getMonth() <= 9 ? today.getFullYear() : today.getFullYear() + 1}-10`;
}

export const DEMO_PROFILE: UserFinancialProfile = {
  salary: 1800,
  extraIncome: 240,
  fixedBills: demoFixedBills(),
  subscriptions: [
    { id: '1', name: 'Spotify Universitário', price: 11.9, dueDay: 12, service: 'spotify', color: '#1DB954' },
    { id: '2', name: 'Netflix com anúncios', price: 20.9, dueDay: 22, service: 'netflix', color: '#E50914' },
  ],
  categoryBudgets: [
    { id: 'alimentacao', name: 'Alimentação', limit: 500, spent: 466, color: '#22c55e', background: '#DCFCE7' },
    { id: 'lazer', name: 'Lazer', limit: 120, spent: 88, color: '#a855f7', background: '#F3E8FF' },
    { id: 'transporte', name: 'Transporte', limit: 200, spent: 150, color: '#eab308', background: '#FEF9C3' },
    { id: 'saude', name: 'Saúde', limit: 150, spent: 92, color: '#ef4444', background: '#FEE2E2' },
    { id: 'educacao', name: 'Educação', limit: 500, spent: 380, color: '#3b82f6', background: '#DBEAFE' },
    { id: 'casa', name: 'Casa & Moradia', limit: 1000, spent: 759, color: '#f97316', background: '#FFEDD5' },
    { id: 'despesasPessoais', name: 'Despesas Pessoais', limit: 200, spent: 125, color: '#ec4899', background: '#FCE7F3' },
    { id: 'outros', name: 'Outros', limit: 60, spent: 15, color: '#0f766e', background: '#CCFBF1' },
  ],
  piggyBanks: [
    {
      id: 1,
      title: 'Viagem de outubro',
      description: 'Feriadão com as amigas',
      savedAmount: 355,
      goalAmount: 1200,
      progress: 30,
      iconType: 'viagem',
      progressColor: '#176b58',
      // Prazo no próximo outubro: dá o "guarde R$ X por mês" igual em Metas, no painel e no plano da IA
      deadline: nextOctober(),
    },
    {
      id: 2,
      title: 'Reserva do aperto',
      description: 'Para não passar sufoco no fim do mês',
      savedAmount: 85,
      goalAmount: 500,
      progress: 17,
      iconType: 'reserva',
      progressColor: '#d68a58',
    },
  ],
};

/**
 * Extrato da Júlia: semeada no Postgres junto com a conta demo para o Dashboard
 * mostrar o "delivery estourando" (3 pedidos iFood) e a evolução do mês anterior.
 * Datas relativas a `monthBack` meses atrás (0 = mês atual, nunca no futuro).
 */
export function demoTransactions(monthBack: number, today = new Date()): DemoTransactionSeed[] {
  const year = today.getFullYear();
  const month = today.getMonth() - monthBack;
  const lastDay = new Date(year, month + 1, 0).getDate();
  const cap = (day: number) => Math.min(Math.max(day, 1), lastDay, monthBack === 0 ? today.getDate() : lastDay);
  const d = (day: number, kind: DemoTransactionSeed['kind'], amount: number, description: string,
    categorySlug: string | null, method: DemoTransactionSeed['method'], impulse = false): DemoTransactionSeed =>
    ({ kind, amount, day: cap(day), description, categorySlug, method, impulse });

  const rows: DemoTransactionSeed[] = [
    d(5, 'receita', DEMO_PROFILE.salary, 'Salário', 'salario', 'deposito'),
    d(18, 'receita', DEMO_PROFILE.extraIncome, 'Bicos do fim de semana', 'extra', 'pix'),
    // No mês atual só os boletos já pagos viram despesa (os outros aparecem em Boletos)
    ...demoFixedBills(today)
      .filter((b) => monthBack > 0 || b.paidMonth)
      .map((b) => d(b.dueDay, 'despesa', b.value, b.title, b.category ?? 'casa', 'boleto')),
    ...DEMO_PROFILE.subscriptions.map((s) => d(s.dueDay, 'despesa', s.price, s.name, 'assinaturas', 'credito')),
    d(2, 'despesa', 186.4, 'Supermercado Dia', 'alimentacao', 'debito'),
    d(3, 'despesa', 22, 'Recarga do busão', 'transporte', 'pix'),
    d(6, 'despesa', 32.4, 'Farmácia São João', 'saude', 'debito'),
    d(8, 'despesa', 14, 'Cinema com amigos', 'lazer', 'pix'),
    d(9, 'despesa', 58.9, 'iFood · Pizza', 'alimentacao', 'credito', true),
    d(11, 'despesa', 18.9, '99 para o estágio', 'transporte', 'pix'),
    d(13, 'despesa', 64.9, 'Camiseta na promoção', 'despesasPessoais', 'credito', true),
    d(14, 'despesa', 12.4, 'Padaria', 'alimentacao', 'dinheiro'),
    d(15, 'despesa', 38.5, 'iFood · Lanche da madrugada', 'alimentacao', 'credito', true),
    d(16, 'despesa', 45, 'Marmitas da semana', 'alimentacao', 'pix'),
    d(19, 'despesa', 79.9, 'iFood · Combo do fim de semana', 'alimentacao', 'credito', true),
    d(18, 'despesa', 59.9, 'Fone de ouvido', 'despesasPessoais', 'credito', true),
    d(21, 'despesa', 44.9, 'iFood · Hambúrguer', 'alimentacao', 'credito', true),
    d(23, 'despesa', 35, 'Rolê com a turma', 'lazer', 'pix'),
    d(25, 'despesa', 60, 'Consulta no dentista', 'saude', 'pix'),
    d(27, 'despesa', 21.8, 'Uber para casa', 'transporte', 'pix'),
  ];

  // Variação mensal para a evolução ter graça (0 = mês atual)
  const FACTORS = [1, 1.08, 0.95, 1.12];
  const factor = FACTORS[monthBack] ?? 1;
  if (factor === 1) return rows;
  return rows.map((r) => (r.kind === 'despesa' ? { ...r, amount: Math.round(r.amount * factor * 100) / 100 } : r));
}
