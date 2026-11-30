import type { IconType } from 'react-icons';
import { LuBookOpen, LuBuilding2, LuDroplet, LuHouse, LuSmartphone, LuWifi, LuZap } from 'react-icons/lu';
import type { FixedBillItem, SubscriptionItem } from '../../types/auth';
import { categoryById } from '../../data/transactionCategories';
import { toIsoMonth } from '../../utils/dates';

/**
 * Contas da aba "Boletos e assinaturas" de Transações.
 * O status de cada boleto é calculado para o mês escolhido no topo, igual ao GET /bills e /reminders do servidor:
 * pago (paidMonth = mês), vencido, vence hoje, vence em breve ou mais para frente.
 */

/** "Já paguei" só vale para o mês de hoje: o perfil guarda um paidMonth por boleto. */
export type BillState = 'paid' | 'late' | 'today' | 'soon' | 'later' | 'closed';

export interface BillView {
  bill: FixedBillItem;
  state: BillState;
  /** Dia do vencimento dentro do mês (31 em novembro vira 30). */
  day: number;
  /** Dias até vencer (negativo = venceu há tantos dias). Só faz sentido no mês de hoje. */
  daysUntil: number;
}

/** Quantos dias antes o sino do topo começa a avisar (GET /reminders). */
export const REMIND_DAYS = 3;
/** "Vence nos próximos 7 dias" do resumo. */
export const SOON_DAYS = 7;

export const daysInMonth = (monthKey: string) => {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m, 0).getDate();
};

export const currentMonthKey = (today = new Date()) => toIsoMonth(today.getFullYear(), today.getMonth());

/** Status de um boleto no mês `monthKey` ("aaaa-mm"). */
export function billView(bill: FixedBillItem, monthKey: string, today = new Date()): BillView {
  const day = Math.min(bill.dueDay, daysInMonth(monthKey));
  const thisMonth = currentMonthKey(today);
  if (monthKey < thisMonth) return { bill, state: 'closed', day, daysUntil: -99 };
  if (monthKey > thisMonth) return { bill, state: 'later', day, daysUntil: 99 };
  const daysUntil = day - today.getDate();
  if (bill.paidMonth === monthKey) return { bill, state: 'paid', day, daysUntil };
  if (daysUntil < 0) return { bill, state: 'late', day, daysUntil };
  if (daysUntil === 0) return { bill, state: 'today', day, daysUntil };
  if (daysUntil <= SOON_DAYS) return { bill, state: 'soon', day, daysUntil };
  return { bill, state: 'later', day, daysUntil };
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Texto do selo: "Venceu há 2 dias", "Vence hoje", "Vence em 4 dias", "Pago"… */
export function stateLabel(v: BillView) {
  switch (v.state) {
    case 'paid':
      return 'Pago';
    case 'late':
      return `Venceu há ${plural(-v.daysUntil, 'dia', 'dias')}`;
    case 'today':
      return 'Vence hoje';
    case 'soon':
      return v.daysUntil === 1 ? 'Vence amanhã' : `Vence em ${v.daysUntil} dias`;
    case 'closed':
      return 'Mês encerrado';
    default:
      return `Vence dia ${String(v.day).padStart(2, '0')}`;
  }
}

/** Grupos da lista, nesta ordem. */
export const GROUPS: { id: string; title: string; states: BillState[] }[] = [
  { id: 'attention', title: 'Precisa de atenção', states: ['late', 'today'] },
  { id: 'next', title: 'Próximos dias', states: ['soon', 'later'] },
  { id: 'paid', title: 'Já pagos', states: ['paid'] },
  { id: 'closed', title: 'Boletos do mês', states: ['closed'] },
];

export const isOpen = (s: BillState) => s === 'late' || s === 'today' || s === 'soon' || s === 'later';

/** Números dos cartões de resumo. */
export function billTotals(views: BillView[]) {
  const total = views.reduce((s, v) => s + v.bill.value, 0);
  const paid = views.filter((v) => v.state === 'paid').reduce((s, v) => s + v.bill.value, 0);
  const open = views.filter((v) => isOpen(v.state));
  const late = views.filter((v) => v.state === 'late');
  const soon = views.filter((v) => v.state === 'today' || (v.state === 'soon' && v.daysUntil <= SOON_DAYS));
  return {
    total,
    paid,
    left: open.reduce((s, v) => s + v.bill.value, 0),
    late,
    soon,
    soonValue: soon.reduce((s, v) => s + v.bill.value, 0),
  };
}

/** Ícone pelo nome do boleto (luz, água, internet…); se não reconhecer, o da categoria. */
export function billIcon(bill: FixedBillItem): IconType {
  const t = bill.title.toLowerCase();
  if (/luz|energia|enel|eletric/.test(t)) return LuZap;
  if (/água|agua|saneamento|sabesp/.test(t)) return LuDroplet;
  if (/internet|fibra|wi-?fi/.test(t)) return LuWifi;
  if (/condom/.test(t)) return LuBuilding2;
  if (/aluguel|kitnet|apartamento|casa/.test(t)) return LuHouse;
  if (/celular|telefone|pós-pago|pos-pago/.test(t)) return LuSmartphone;
  if (/faculdade|escola|curso|mensalidade/.test(t)) return LuBookOpen;
  return categoryById(bill.category).icon;
}

/* ---------- Assinaturas ---------- */

/** Preços oficiais do GET /market/subscriptions: serviço → { plano: preço }. */
export type OfficialPrices = Record<string, Record<string, number>>;

/** O servidor chama a Amazon de "prime". */
const MARKET_KEY: Record<SubscriptionItem['service'], string> = {
  netflix: 'netflix',
  spotify: 'spotify',
  amazon: 'prime',
  other: '',
};

export const SERVICE_LABEL: Record<SubscriptionItem['service'], string> = {
  netflix: 'Netflix',
  spotify: 'Spotify',
  amazon: 'Amazon Prime',
  other: 'Outro',
};

export const SERVICE_COLOR: Record<SubscriptionItem['service'], string> = {
  netflix: '#e50914',
  spotify: '#1db954',
  amazon: '#0f79af',
  other: '#7c3aed',
};

/** Planos oficiais do serviço, do mais barato para o mais caro: [["Padrão com anúncios", 20.9], …]. */
export const officialPlans = (service: SubscriptionItem['service'], prices: OfficialPrices) =>
  Object.entries(prices[MARKET_KEY[service]] ?? {}).sort((a, b) => a[1] - b[1]);

/**
 * Compara com o plano oficial mais barato do mesmo serviço (a mesma regra da tela de Insights).
 * `null` = sem preço oficial para comparar (serviço "Outro" ou sem internet).
 */
export function priceCheck(sub: SubscriptionItem, prices: OfficialPrices) {
  const plans = officialPlans(sub.service, prices);
  if (!plans.length) return null;
  const [cheapestName, cheapest] = plans.reduce((a, b) => (b[1] < a[1] ? b : a));
  if (sub.price > cheapest + 0.005) return { kind: 'cheaper' as const, plan: cheapestName, price: cheapest, saves: sub.price - cheapest };
  return { kind: 'ok' as const };
}

/** Próxima cobrança: este mês se o dia ainda não passou, senão o mês que vem. */
export function nextCharge(dueDay: number, today = new Date()) {
  const y = today.getFullYear();
  const m = today.getMonth();
  const clamp = (yy: number, mm: number) => Math.min(dueDay, new Date(yy, mm + 1, 0).getDate());
  const d = clamp(y, m);
  if (d > today.getDate()) return new Date(y, m, d);
  return new Date(y, m + 1, clamp(y, m + 1));
}

export const ddmm = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
