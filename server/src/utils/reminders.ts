import type { StoredUserRecord, UserFinancialProfile } from '../types/domain.js';
import { billStatus } from './dashboard.js';

/**
 * Compartilhado entre a rota POST /reminders/whatsapp (envio manual) e o
 * agendador diário de boletos: mesma regra de "precisa de atenção", mesmo
 * formato de mensagem — o template da Meta recebe o texto pronto na {{2}}.
 */

const TZ = 'America/Sao_Paulo';

const spDateTimeFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

/** "Agora" como Date cujos campos locais são o relógio de São Paulo (para billStatus). */
export function saoPauloNow(): Date {
  const parts = spDateTimeFormat.formatToParts(new Date());
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return new Date(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
}

/** Chave de dedup diária: "aaaa-mm-dd" no fuso de São Paulo. */
export function saoPauloTodayKey(): string {
  const parts = spDateTimeFormat.formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/**
 * Telefone BR → dígitos internacionais sem "+" (ex.: "(11) 99999-8888" → "5511999998888").
 * Devolve null quando não dá para interpretar como celular/fixo brasileiro.
 */
export function normalizePhone(raw: string): string | null {
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0') && d.length > 10) d = d.slice(1); // tronco nacional "0" antes do DDD
  if (d.length === 10 || d.length === 11) d = `55${d}`; // sem DDI → Brasil
  // Com DDI: 55 + DDD(2) + número(8-9) = 12-13 dígitos.
  if (!/^55\d{10,11}$/.test(d)) return null;
  return d;
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] || 'você';

interface BillAlert {
  title: string;
  value: number;
  dueDay: number;
  daysUntilDue: number;
  code: string;
  label: string;
}

/** Boletos que pedem atenção — mesma regra do GET /reminders e do sino do TopNav. */
export function billsNeedingAttention(profile: UserFinancialProfile, today = saoPauloNow()): BillAlert[] {
  const month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  return profile.fixedBills
    .map((b) => ({ title: b.title, value: b.value, dueDay: b.dueDay, ...billStatus(b.dueDay, today, b.paidMonth === month) }))
    .filter((b) => b.code === 'overdue' || (b.code === 'pending' && b.daysUntilDue <= 3) || b.code === 'today')
    .sort((a, b) => a.daysUntilDue - b.daysUntilDue);
}

/**
 * Texto da variável {{2}} do template de boletos (o nome vai na {{1}}).
 * Só quantidades — sem títulos nem valores: se o número estiver errado,
 * a mensagem não entrega os dados financeiros de outra pessoa (LGPD).
 */
export function billReminderText(user: StoredUserRecord): string | null {
  const bills = billsNeedingAttention(user.profile);
  if (bills.length === 0) return null;
  const overdue = bills.filter((b) => b.code === 'overdue').length;
  const today = bills.filter((b) => b.code === 'today').length;
  const soon = bills.length - overdue - today;
  const parts: string[] = [];
  if (overdue) parts.push(`${overdue} ${overdue === 1 ? 'vencido' : 'vencidos'}`);
  if (today) parts.push(`${today} vence${today === 1 ? '' : 'm'} hoje`);
  if (soon) parts.push(`${soon} vence${soon === 1 ? '' : 'm'} em poucos dias`);
  return `Você tem ${bills.length} ${bills.length === 1 ? 'boleto' : 'boletos'} pedindo atenção: ${parts.join(', ')}. Abra o Paggo para conferir.`;
}

/** Texto da variável {{2}} do template de economia (insight do Dashboard). Só o %. */
export function savingReminderText(user: StoredUserRecord): string | null {
  const goals = (user.profile.piggyBanks ?? []).filter((g) => g.goalAmount > g.savedAmount);
  if (goals.length === 0) return null;
  const g = goals[0];
  const pct = Math.round((g.savedAmount / g.goalAmount) * 100);
  return `Sua meta está ${pct}% concluída — um aporte pequeno hoje te deixa mais perto. Abra o Paggo e veja o plano.`;
}

export { firstName };
