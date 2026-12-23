import type { AiPlanAction } from '../types/auth';
import { ApiError, apiRequest, readAuthToken } from './apiClient';
import { brlInt } from '../utils/format';

/**
 * Plano com IA e Assistente do Paggo.
 * Com sessão ativa chama POST /ai/plan e POST /assistant/chat (Gemini no servidor,
 * com fallback local lá). Sem API, usa os mesmos fallbacks aqui com os números
 * que a tela já tem — o chat e o plano respondem em qualquer modo.
 */

export interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
}

/** Recorte dos dados da tela usado nos fallbacks locais (espelha o AiContext do servidor). */
export interface AiUiContext {
  /** R$ que ainda cabe no teto de alimentação (null = sem teto). */
  foodLeft?: number | null;
  foodLabel?: string;
  /** Meta em andamento mais próxima do fim. */
  goalId?: number;
  goalTitle?: string;
  goalLeft?: number | null;
  /** Quanto guardar por mês até o prazo (o mesmo valor da tela de Metas; 0 = sem prazo). */
  goalPerMonth?: number;
  goalPct?: number;
  subsTotal?: number;
  monthIncome?: number;
  monthExpense?: number;
  /** Categoria com teto mais apertada. */
  topCatLabel?: string;
  topCatLimit?: number;
  topCatSpent?: number;
}

/**
 * Meta sem prazo: sugere guardar 10% da renda por mês (múltiplo de R$ 10, sem passar do que falta).
 * Mesma regra do servidor (suggestedSaving em backend/src/utils/ai.ts) e do insight do painel.
 */
export function suggestedSaving(left: number, monthlyIncome: number) {
  return Math.min(Math.ceil(left), Math.max(10, Math.round((monthlyIncome * 0.1) / 10) * 10));
}

/**
 * Monta o recorte da tela usado nos fallbacks locais (Dashboard e chat chamam daqui,
 * com os mesmos dados que alimentam os cards).
 */
export function buildAiUiContext(input: {
  income: number;
  expense: number;
  budgets: Array<{ id: string; name: string; limit: number; spent: number }>;
  subscriptionsTotal: number;
  goal?: { id?: number; title: string; left: number; progress: number; perMonth?: number } | null;
}): AiUiContext {
  const food = input.budgets.find((b) => b.id === 'alimentacao');
  const top = input.budgets.filter((b) => b.limit > 0).sort((a, b) => b.spent / b.limit - a.spent / a.limit)[0];
  return {
    foodLeft: food && food.limit > 0 ? food.limit - food.spent : null,
    foodLabel: food?.name ?? 'alimentação',
    goalId: input.goal?.id,
    goalTitle: input.goal?.title,
    goalLeft: input.goal ? input.goal.left : null,
    goalPerMonth: input.goal?.perMonth ?? 0,
    goalPct: input.goal ? Math.round(input.goal.progress * 100) : 0,
    subsTotal: input.subscriptionsTotal,
    monthIncome: input.income,
    monthExpense: input.expense,
    topCatLabel: top?.name,
    topCatLimit: top?.limit,
    topCatSpent: top?.spent,
  };
}

/* ------------------------------- Plano ------------------------------- */

/** Plano local: mesma lógica do fallback do servidor (Meta + Economia + terceira). */
export function localPlan(ui: AiUiContext): AiPlanAction[] {
  const actions: AiPlanAction[] = [];
  const balance = (ui.monthIncome ?? 0) - (ui.monthExpense ?? 0);

  if (ui.goalLeft != null && ui.goalLeft > 0) {
    actions.push({
      text: `Guarde **${brlInt(ui.goalPerMonth || suggestedSaving(ui.goalLeft, ui.monthIncome ?? 0))} por mês** no cofrinho${ui.goalTitle ? ` "${ui.goalTitle}"` : ''}.`,
      detail: `Faltam ${brlInt(ui.goalLeft)} para a meta${ui.goalPct ? ` (${ui.goalPct}% completa)` : ''}.`,
      tag: 'Meta',
    });
  } else {
    actions.push({
      text: 'Crie um cofrinho e guarde um valor fixo por mês.',
      detail: 'Uma reserva evita aperto quando aparece gasto inesperado.',
      tag: 'Meta',
    });
  }

  if (ui.topCatLabel && ui.topCatLimit) {
    const weekly = Math.max(10, Math.round(((ui.topCatLimit - (ui.topCatSpent ?? 0)) / 4)));
    actions.push({
      text: `Tente gastar até **${brlInt(weekly)} por semana** em ${ui.topCatLabel.toLowerCase()}.`,
      detail: `Já saiu ${brlInt(ui.topCatSpent ?? 0)} do teto de ${brlInt(ui.topCatLimit)}.`,
      tag: 'Economia',
    });
  } else {
    actions.push({
      text: 'Defina um teto para a categoria que mais pesa no mês.',
      detail: 'O Paggo avisa quando chegar perto de 80% do combinado.',
      tag: 'Economia',
    });
  }

  if (balance < 0) {
    actions.push({
      text: `O mês fechou **${brlInt(-balance)} no vermelho**.`,
      detail: 'Corte o maior gasto por impulso primeiro — é o ajuste mais rápido.',
      tag: 'Atenção',
    });
  } else if (ui.subsTotal) {
    actions.push({
      text: `Suas assinaturas somam **${brlInt(ui.subsTotal)}/mês** (${brlInt(ui.subsTotal * 12)}/ano).`,
      detail: 'Cancelar a que você menos usa já libera dinheiro para a meta.',
      tag: 'Dica',
    });
  } else {
    actions.push({
      text: `Ainda sobram **${brlInt(Math.max(balance, 0))}** no plano do mês.`,
      detail: 'Anote os gastos do dia a dia para ver para onde esse valor vai.',
      tag: 'Dica',
    });
  }

  return actions;
}

/**
 * Plano do mês. Quando a cota do grátis estoura no servidor (403), `blocked` traz
 * a mensagem de upgrade — a tela mostra o convite do Premium em vez das ações.
 */
export async function fetchAiPlan(ui: AiUiContext): Promise<{ actions: AiPlanAction[]; blocked?: string }> {
  if (readAuthToken()) {
    try {
      const res = await apiRequest<{ actions: AiPlanAction[] }>('/ai/plan', { method: 'POST' });
      if (res.actions?.length) return { actions: res.actions };
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) return { actions: [], blocked: err.message };
      /* API fora do ar → plano local */
    }
  }
  return { actions: localPlan(ui) };
}

/* ---------------------------- Assistente ---------------------------- */

/** Pedido de dica para gastar menos (não é "posso gastar?"). */
const WANTS_TIPS = /economiz|gastar menos|cortar|reduzir|diminuir|poupar|dica/;

/** Respostas locais do assistente: espelha o fallback do servidor com os números da tela. */
export function localChat(message: string, ui: AiUiContext): string {
  const m = message.toLowerCase();

  // "como economizar no delivery?" → dica de economia (antes caía no "pode pedir")
  if (WANTS_TIPS.test(m)) {
    if (ui.foodLeft != null && /pizza|ifood|delivery|lanche|comida|mercado|aliment|restaurante/.test(m)) {
      return ui.foodLeft > 0
        ? `Em ${ui.foodLabel ?? 'alimentação'} ainda restam ${brlInt(ui.foodLeft)} do teto. Troque um pedido por comida de casa e anote cada gasto: já faz diferença.`
        : `${ui.foodLabel ?? 'Alimentação'} já passou do teto este mês. Segure essa categoria até a virada e combine um valor por semana no mês que vem.`;
    }
    if (ui.topCatLabel && ui.topCatLimit) {
      return `O primeiro corte mais fácil é ${ui.topCatLabel.toLowerCase()}: já saiu ${brlInt(ui.topCatSpent ?? 0)} do teto de ${brlInt(ui.topCatLimit)}. Segurar essa categoria até o fim do mês já ajuda bastante.`;
    }
    return 'Comece pelo que mais pesa: veja "Onde você mais gastou" nos Insights e crie um limite para essa categoria. O Paggo avisa quando chegar em 80%.';
  }

  if (/pizza|ifood|delivery|lanche|hamburg|restaurante|comer fora|pedir/.test(m)) {
    if (ui.foodLeft == null) {
      return 'Pode pedir com tranquilidade — você ainda não definiu teto para comida. Se quiser, crie um limite na aba Limites para o Paggo te avisar antes de apertar.';
    }
    if (ui.foodLeft <= 0) return `Melhor deixar para amanhã: o teto de ${ui.foodLabel ?? 'comida'} já estourou. Se pedir, passa do combinado do mês.`;
    if (ui.foodLeft <= 100) return `Dá, mas com cuidado: só restam ${brlInt(ui.foodLeft)} no teto de ${ui.foodLabel ?? 'comida'}. Que tal dividir a conta?`;
    return `Pode pedir! Ainda restam ${brlInt(ui.foodLeft)} no teto de ${ui.foodLabel ?? 'comida'} este mês.`;
  }

  if (/meta|viagem|cofrinho|guardar|juntar|falta/.test(m)) {
    if (ui.goalLeft != null && ui.goalLeft > 0) {
      return `Faltam ${brlInt(ui.goalLeft)}${ui.goalTitle ? ` para "${ui.goalTitle}"` : ' para a meta'}. Você já guardou ${ui.goalPct ?? 0}% — cada depósito, mesmo pequeno, encurta o caminho.`;
    }
    return 'Você ainda não tem uma meta em andamento. Que tal criar um cofrinho na aba Metas? Pode ser viagem, reserva ou o que quiser.';
  }

  if (/boleto|atrasar|vencer|luz|conta|multa/.test(m)) {
    return 'Boletos atrasados costumam ter multa e juros por dia — quanto antes pagar, menos pesa. Se estiver apertado, veja no Dashboard qual vence primeiro e pague esse.';
  }

  if (/assinatura|netflix|spotify|streaming|prime/.test(m)) {
    if (ui.subsTotal) return `Suas assinaturas somam ${brlInt(ui.subsTotal)} por mês — ${brlInt(ui.subsTotal * 12)} por ano. Usa todas? Cancelar uma já libera dinheiro para o cofrinho.`;
    return 'Você não cadastrou assinaturas no onboarding. Se tiver alguma, vale anotar para o Paggo somar no mês.';
  }

  if (/saldo|quanto tenho|quanto sobrou|sobrou/.test(m)) {
    const balance = (ui.monthIncome ?? 0) - (ui.monthExpense ?? 0);
    return `Este mês entraram ${brlInt(ui.monthIncome ?? 0)} e saíram ${brlInt(ui.monthExpense ?? 0)}. ${balance >= 0 ? `Sobraram ${brlInt(balance)} até agora.` : `Faltam ${brlInt(-balance)} para fechar no azul.`}`;
  }

  return 'Posso ajudar com limites, boletos, assinaturas e metas. Tente perguntar: "Posso pedir pizza hoje?" ou "Quanto falta para minha meta?".';
}

export interface ChatAction {
  type: 'deposit-goal' | 'log-expense';
  label: string;
  target: number | string;
}

/** Ações locais espelham as do servidor (modo sem API). */
function localActionsFor(message: string, ui: AiUiContext): ChatAction[] {
  const m = message.toLowerCase();
  const actions: ChatAction[] = [];
  if (/guardar|depositar|aporte|juntar|cofrinho|meta/.test(m) && ui.goalId != null && (ui.goalLeft ?? 0) > 0) {
    actions.push({ type: 'deposit-goal', label: 'Guardar R$ 50 agora', target: ui.goalId });
  }
  const isQuestion = /quanto|qual|como|posso|por que|porque/.test(m);
  const food = /pizza|ifood|delivery|lanche|hamburg|restaurante/.test(m);
  if (!WANTS_TIPS.test(m) && (food || (!isQuestion && /gastei|comprei|paguei/.test(m)))) {
    actions.push({ type: 'log-expense', label: 'Anotar esse gasto', target: food ? 'alimentacao' : 'outros' });
  }
  return actions;
}

export async function sendChat(
  message: string,
  history: ChatMsg[],
  ui: AiUiContext,
): Promise<{ reply: string; actions: ChatAction[] }> {
  if (readAuthToken()) {
    try {
      const res = await apiRequest<{ reply: string; actions?: ChatAction[] }>('/assistant/chat', {
        method: 'POST',
        body: JSON.stringify({ message, history }),
      });
      if (res.reply) return { reply: res.reply, actions: res.actions ?? [] };
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) return { reply: err.message, actions: [] };
      /* API fora do ar → resposta local */
    }
  }
  return { reply: localChat(message, ui), actions: localActionsFor(message, ui) };
}
