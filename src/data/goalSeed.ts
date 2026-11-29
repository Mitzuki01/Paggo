import type { GoalMove, PiggyBankItemModel } from '../types/auth';
import { toIsoDate, toIsoMonth } from '../utils/dates';

/** "aaaa-mm-dd" do dia `day` (ou hoje, se ainda não chegou) do mês `back` meses atrás. */
function dayMonthsAgo(back: number, day: number, today: Date) {
  const d = new Date(today.getFullYear(), today.getMonth() - back, 1);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const wanted = Math.min(day, last, back === 0 ? today.getDate() : last);
  return toIsoDate(new Date(d.getFullYear(), d.getMonth(), wanted));
}

/** "aaaa-mm" de `n` meses à frente. */
function monthAhead(n: number, today: Date) {
  const d = new Date(today.getFullYear(), today.getMonth() + n, 1);
  return toIsoMonth(d.getFullYear(), d.getMonth());
}

/** Depósitos mensais (do mais antigo para o mais novo), terminando `endBack` meses atrás. 0 = mês sem depósito. */
function monthly(prefix: string, values: number[], today: Date, endBack = 0): GoalMove[] {
  return values
    .map((amount, i) => {
      const back = endBack + values.length - 1 - i;
      return { id: `${prefix}-${back}`, date: dayMonthsAgo(back, 5, today), amount };
    })
    .filter((m) => m.amount !== 0);
}

const sum = (moves: GoalMove[]) => moves.reduce((s, m) => s + m.amount, 0);

function goal(base: Omit<PiggyBankItemModel, 'savedAmount' | 'progress'>): PiggyBankItemModel {
  const savedAmount = sum(base.moves ?? []);
  return { ...base, savedAmount, progress: Math.round((savedAmount / base.goalAmount) * 100) };
}

/**
 * Metas da conta de teste (demo) — história da Júlia: salário de R$ 1.800,
 * meta "Viagem de outubro" com prazo real em outubro e uma já conquistada.
 * Depósitos dos últimos meses calculados a partir de hoje.
 */
export function demoPiggyBanks(today = new Date()): PiggyBankItemModel[] {
  // Meses até outubro (0 se já estivermos em outubro — a meta fica "para este mês")
  const monthsToOctober = (10 - (today.getMonth() + 1) + 12) % 12;
  return [
    goal({
      id: 1,
      title: 'Viagem de outubro',
      description: 'Feriadão com as amigas',
      goalAmount: 1200,
      iconType: 'viagem',
      progressColor: '#7C3AED',
      deadline: monthAhead(monthsToOctober, today),
      createdAt: dayMonthsAgo(6, 1, today),
      moves: monthly('via', [60, 80, 90, 70, 0, 65], today),
    }),
    goal({
      id: 2,
      title: 'Reserva do aperto',
      description: 'Para não passar sufoco no fim do mês',
      goalAmount: 500,
      iconType: 'reserva',
      progressColor: '#F59E0B',
      createdAt: dayMonthsAgo(7, 1, today),
      moves: monthly('res', [40, 55, 0, 60, 50, 45], today),
    }),
    goal({
      id: 3,
      title: 'Curso de inglês',
      description: 'Semestre para o currículo',
      goalAmount: 900,
      iconType: 'guardar',
      progressColor: '#8B5CF6',
      deadline: monthAhead(6, today),
      createdAt: dayMonthsAgo(4, 1, today),
      moves: monthly('cur', [70, 60, 75, 80], today),
    }),
    goal({
      id: 4,
      title: 'Bike para a faculdade',
      description: 'Economizar o dinheiro do busão',
      goalAmount: 900,
      iconType: 'guardar',
      progressColor: '#10B981',
      createdAt: dayMonthsAgo(9, 1, today),
      completedAt: dayMonthsAgo(3, 5, today),
      moves: monthly('bik', [150, 150, 150, 150, 150, 150], today, 3),
    }),
  ];
}
