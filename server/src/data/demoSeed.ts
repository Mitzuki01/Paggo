import type { UserFinancialProfile } from '../types/domain.js';

export const DEMO_USER_ID = 'demo_user_01';
export const DEMO_EMAIL = 'demo@consumiq.com';
export const DEMO_ALIAS_EMAIL = 'teste@paggo.com';
// A senha demo NÃO fica no código: vem da env DEMO_PASSWORD (server/src/config/env.ts).

/**
 * A conta demo conta a história da Júlia (banca): salário de R$ 1.800,
 * delivery estourando o teto de alimentação e a meta "Viagem de outubro".
 */
export const DEMO_PROFILE: UserFinancialProfile = {
  salary: 1800,
  extraIncome: 240,
  fixedBills: [
    { id: '1', title: 'Mensalidade da faculdade', value: 380, dueDay: 10, category: 'educacao', status: 'Pendente' },
    { id: '2', title: 'Kitnet (aluguel)', value: 620, dueDay: 8, category: 'casa', status: 'Vence hoje' },
    { id: '3', title: 'Conta de luz', value: 89.4, dueDay: 5, category: 'casa', status: 'Vencido' },
    { id: '4', title: 'Celular pós-pago', value: 49.9, dueDay: 18, category: 'casa', status: 'Pendente' },
  ],
  subscriptions: [
    { id: '1', name: 'Spotify Universitário', price: 11.9, dueDay: 12, service: 'spotify', color: '#1DB954' },
    { id: '2', name: 'Netflix com anúncios', price: 20.9, dueDay: 22, service: 'netflix', color: '#E50914' },
  ],
  categoryBudgets: [
    { id: 'alimentacao', name: 'Alimentação', limit: 500, spent: 465, color: '#22c55e', background: '#DCFCE7' },
    { id: 'lazer', name: 'Lazer', limit: 120, spent: 88, color: '#a855f7', background: '#F3E8FF' },
    { id: 'transporte', name: 'Transporte', limit: 200, spent: 150, color: '#eab308', background: '#FEF9C3' },
    { id: 'saude', name: 'Saúde', limit: 90, spent: 32, color: '#ef4444', background: '#FEE2E2' },
    { id: 'educacao', name: 'Educação', limit: 400, spent: 380, color: '#3b82f6', background: '#DBEAFE' },
    { id: 'casa', name: 'Casa & Moradia', limit: 760, spent: 709, color: '#f97316', background: '#FFEDD5' },
    { id: 'despesasPessoais', name: 'Despesas Pessoais', limit: 100, spent: 64, color: '#ec4899', background: '#FCE7F3' },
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
