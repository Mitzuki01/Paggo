/**
 * Contas do painel compartilhadas pelas rotas: limites (alerta 80%),
 * séries mensais e datas de vencimento de boletos/assinaturas.
 */

export const WARN_AT = 0.8;
export type LimitStatus = 'ok' | 'warn' | 'bad';
export const limitStatus = (used: number): LimitStatus => (used > 1 ? 'bad' : used >= WARN_AT ? 'warn' : 'ok');

/**
 * Depósito em cofrinho ("Cofrinho: <meta>"): sai do saldo, mas não é gasto —
 * fica fora do gasto por categoria e dos limites (mesma regra do front em financeSummary.ts).
 */
export const isGoalDeposit = (t: { kind: string; category: string; description: string }) =>
  t.kind === 'despesa' && t.category === 'outros' && t.description.startsWith('Cofrinho: ');

/**
 * Mês "de hoje" no fuso do usuário (America/Sao_Paulo). UTC puro erra a virada:
 * entre 21h e 23:59 do último dia do mês em Brasília já seria o mês seguinte.
 */
export const currentMonthKey = (now = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now);
  const y = parts.find((p) => p.type === 'year')!.value;
  const m = parts.find((p) => p.type === 'month')!.value;
  return `${y}-${m}`;
};

/** R$ 420,00 — formato amigável das mensagens de alerta. */
export const brl = (v: number) =>
  `R$ ${Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export interface LimitAlert {
  categoryId: string;
  name: string;
  limit: number;
  spent: number;
  used: number;
  left: number;
  status: LimitStatus;
  /** "Alimentação passou de 80% do limite (Sobrou R$ 420)" / "estourou o limite (Passou R$ 50)". */
  message: string;
}

/** Monta o alerta quando a categoria chega a 80% do teto; null quando ainda está tranquila. */
export function buildLimitAlert(budget: { id: string; name: string; limit: number }, spent: number): LimitAlert | null {
  if (budget.limit <= 0) return null;
  const used = spent / budget.limit;
  const status = limitStatus(used);
  if (status === 'ok') return null;
  const left = budget.limit - spent;
  const message =
    status === 'bad'
      ? `${budget.name} estourou o limite do mês (Passou ${brl(-left)})`
      : `${budget.name} passou de 80% do limite (Sobrou ${brl(left)})`;
  return { categoryId: budget.id, name: budget.name, limit: budget.limit, spent, used, left, status, message };
}

/** Status do boleto a partir do dia de vencimento (contas mensais, mês corrente). */
export function billStatus(dueDay: number, today = new Date(), paid = false) {
  const daysUntilDue = dueDay - today.getDate();
  if (paid) {
    return { daysUntilDue, code: 'paid' as const, label: 'Pago' };
  }
  if (daysUntilDue < 0) {
    const days = -daysUntilDue;
    return { daysUntilDue, code: 'overdue' as const, label: `Vencido há ${days} ${days === 1 ? 'dia' : 'dias'}` };
  }
  if (daysUntilDue === 0) return { daysUntilDue, code: 'today' as const, label: 'Vence hoje' };
  return { daysUntilDue, code: 'pending' as const, label: `Vence em ${daysUntilDue} ${daysUntilDue === 1 ? 'dia' : 'dias'}` };
}
