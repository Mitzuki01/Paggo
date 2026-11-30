import { demoPiggyBanks } from './goalSeed';
import type { AuthUser, UserFinancialProfile } from '../types/auth';

export const DEFAULT_CATEGORIES = [
  { id: 'alimentacao', name: 'Alimentação', limit: 500, spent: 466, color: '#22c55e', background: '#DCFCE7' },
  { id: 'lazer', name: 'Lazer', limit: 120, spent: 88, color: '#a855f7', background: '#F3E8FF' },
  { id: 'transporte', name: 'Transporte', limit: 200, spent: 150, color: '#eab308', background: '#FEF9C3' },
  { id: 'saude', name: 'Saúde', limit: 150, spent: 92, color: '#ef4444', background: '#FEE2E2' },
  { id: 'educacao', name: 'Educação', limit: 500, spent: 380, color: '#3b82f6', background: '#DBEAFE' },
  { id: 'casa', name: 'Casa & Moradia', limit: 1000, spent: 759, color: '#f97316', background: '#FFEDD5' },
  { id: 'despesasPessoais', name: 'Despesas Pessoais', limit: 200, spent: 125, color: '#ec4899', background: '#FCE7F3' },
  { id: 'outros', name: 'Outros', limit: 60, spent: 15, color: '#0f766e', background: '#CCFBF1' },
];

/**
 * A conta demo conta a história da Júlia (banca): salário de R$ 1.800,
 * delivery estourando o teto de alimentação e a meta "Viagem de outubro".
 */
/** Boletos da Júlia relativos a hoje (espelho de demoFixedBills do servidor): 2 pagos, 1 vencido há 2 dias, 1 vence em 3 dias. */
function demoFixedBills(today = new Date()): UserFinancialProfile['fixedBills'] {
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

export const DEMO_PROFILE: UserFinancialProfile = {
  salary: 1800,
  extraIncome: 240,
  fixedBills: demoFixedBills(),
  subscriptions: [
    { id: '1', name: 'Spotify Universitário', price: 11.90, dueDay: 12, service: 'spotify', color: '#1DB954' },
    { id: '2', name: 'Netflix com anúncios', price: 20.90, dueDay: 22, service: 'netflix', color: '#E50914' },
  ],
  categoryBudgets: DEFAULT_CATEGORIES,
  piggyBanks: demoPiggyBanks(),
};

/** Perfil usado nas telas: o que a pessoa preencheu no onboarding ou, sem ele, o da conta demo. */
export const activeProfile = (user: AuthUser | null | undefined): UserFinancialProfile =>
  user?.profile && user.isConfigured ? user.profile : DEMO_PROFILE;
