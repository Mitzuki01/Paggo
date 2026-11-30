import { env } from '../config/env.js';

/**
 * Motor de IA do Paggo: chama o Gemini (REST, sem SDK) quando GEMINI_API_KEY existe;
 * sem chave ou em caso de falha, cai para respostas determinísticas montadas com os
 * mesmos números — a demo nunca depende de internet nem de cota da API.
 *
 * LGPD: os prompts só recebem sanitizeForAi + totais do mês — nunca nome, e-mail, CPF ou IDs.
 */

export interface AiPlanActionApi {
  text: string;
  detail: string;
  tag: 'Meta' | 'Economia' | 'Dica' | 'Atenção';
}

export interface AiContext {
  plan: 'free' | 'premium';
  monthlyIncome: number;
  fixedBillsTotal: number;
  subscriptionsTotal: number;
  categories: Array<{ category: string; monthlyLimit: number; spent: number }>;
  piggyBanks: Array<{ id?: string | number; goalAmount: number; savedAmount: number; progressPct: number; title?: string; perMonth?: number }>;
  /** Totais do mês atual, vindos das transações. */
  month: { income: number; expense: number; balance: number };
  /** Dias restantes no mês corrente. */
  daysLeftInMonth?: number;
  /** 3 maiores gastos do mês (categoria + valor — sem descrição, LGPD). */
  topExpenses?: Array<{ category: string; amount: number }>;
  /** Boletos vencidos ou vencendo hoje. */
  overdueBills?: Array<{ name: string; amount: number; status: 'overdue' | 'today' }>;
  /** Cotações de mercado (Firecrawl; pode estar ausente). */
  market?: { usd: number; usdChangePct: number };
  /** Assinaturas com o preço atual no site oficial, quando disponível. */
  subscriptions?: Array<{ name: string; price: number; service?: string; sitePrice?: number }>;
}

/** Ação executável sugerida na resposta do chat (renderizada como botão no front). */
export interface ChatAction {
  type: 'deposit-goal' | 'log-expense';
  label: string;
  /** deposit-goal: índice do cofrinho no perfil. log-expense: id da categoria. */
  target: number | string;
}

export const ASSISTANT_SYSTEM_PROMPT = `Você é o Paggo, o assistente financeiro do app de mesmo nome.
Regras de personalidade:
- Fale português brasileiro, curto e direto: no máximo 3 frases por resposta.
- Linguagem coloquial, como uma amiga que entende de dinheiro. Empatia primeiro.
- É PROIBIDO usar jargões: "CDI", "EBITDA", "amortização", "fluxo de caixa", "rentabilidade", "ativo", "passivo".
- Diga "dinheiro que entrou", "dinheiro que saiu", "quanto sobrou", "teto de gastos".
- Use os números do contexto quando existirem (limites, metas, boletos, cotações, dias restantes). Nunca peça dados pessoais.
- Não invente números: se faltar informação, diga o que a pessoa pode conferir no app.
- Quando fizer sentido, aponte o próximo passo prático (guardar no cofrinho, revisar uma categoria, anotar um gasto).`;

const PLAN_SYSTEM_PROMPT = `${ASSISTANT_SYSTEM_PROMPT}

Você monta um plano de ação mensal. Responda APENAS um array JSON (sem markdown, sem texto fora do array)
com 3 objetos no formato:
[{"text":"ação com **valor** em negrito","detail":"uma linha explicando o porquê","tag":"Meta|Economia|Dica|Atenção"}]
Regras: sempre uma ação de Meta (cofrinho ou reserva), uma de Economia (categoria com limite) e a terceira
livre (Dica ou Atenção). Valores em reais do contexto, prazos concretos.`;

const PLAN_TAG = new Set(['Meta', 'Economia', 'Dica', 'Atenção']);

async function gemini(prompt: string, system: string, maxTokens = 1024): Promise<string | null> {
  if (!env.geminiApiKey) return null;
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${env.geminiModel}:generateContent?key=${env.geminiApiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          // thinkingBudget 0: Gemini 3 "pensa" antes de responder e os tokens de
          // raciocínio contam no maxOutputTokens — sem isso a resposta corta no meio.
          generationConfig: { temperature: 0.4, maxOutputTokens: maxTokens, thinkingConfig: { thinkingBudget: 0 } },
        }),
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    return data.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
  } catch {
    return null;
  }
}

const ctxJson = (ctx: AiContext) => JSON.stringify(ctx, null, 0);

/* ----------------------------- Plano com IA ----------------------------- */

function parsePlan(raw: string): AiPlanActionApi[] | null {
  const cleaned = raw.replace(/```(?:json)?/g, '').trim();
  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  if (start < 0 || end <= start) return null;
  try {
    const arr = JSON.parse(cleaned.slice(start, end + 1)) as unknown[];
    const actions = arr
      .map((a) => a as Partial<AiPlanActionApi>)
      .filter((a): a is AiPlanActionApi =>
        Boolean(a?.text && a.detail && a.tag && PLAN_TAG.has(a.tag)),
      );
    return actions.length ? actions.slice(0, 4) : null;
  } catch {
    return null;
  }
}

/** Meta sem prazo: sugere guardar 10% da renda por mês (múltiplo de R$ 10, sem passar do que falta). */
export function suggestedSaving(left: number, monthlyIncome: number) {
  return Math.min(Math.ceil(left), Math.max(10, Math.round((monthlyIncome * 0.1) / 10) * 10));
}

/** Meta em andamento mais perto de terminar (a mesma que o painel destaca). */
export function focusGoal(goals: AiContext['piggyBanks']) {
  return goals
    .filter((g) => g.goalAmount > g.savedAmount)
    .sort((a, b) => a.goalAmount - a.savedAmount - (b.goalAmount - b.savedAmount))[0];
}

/** Plano determinístico com os mesmos dados da IA (fallback sem chave/cota). */
export function buildLocalPlan(ctx: AiContext): AiPlanActionApi[] {
  const actions: AiPlanActionApi[] = [];
  const brl = (v: number) => `R$ ${Math.round(v).toLocaleString('pt-BR')}`;
  // Mesma meta e mesmo valor por mês que o painel e a tela de Metas mostram
  const goal = focusGoal(ctx.piggyBanks);
  const leftover = ctx.month.income - ctx.month.expense;

  // 1. Meta
  if (goal) {
    const left = goal.goalAmount - goal.savedAmount;
    // Com prazo: o valor da tela de Metas. Sem prazo: 10% da renda (mesma regra do painel).
    const perMonth = goal.perMonth || suggestedSaving(left, ctx.monthlyIncome);
    actions.push({
      text: `Guarde **${brl(perMonth)} por mês** no cofrinho.`,
      detail: `Faltam ${brl(left)} para a meta (${goal.progressPct}% completa).`,
      tag: 'Meta',
    });
  } else {
    actions.push({
      text: `Sobrou ${brl(Math.max(leftover, 0))} no mês: mande uma parte para uma reserva.`,
      detail: 'Uma reserva evita aperto quando aparece gasto inesperado.',
      tag: 'Meta',
    });
  }

  // 2. Economia: categoria mais apertada com teto
  const tight = ctx.categories
    .filter((c) => c.monthlyLimit > 0)
    .sort((a, b) => b.spent / b.monthlyLimit - a.spent / a.monthlyLimit)[0];
  if (tight) {
    const weekly = Math.max(10, Math.round((tight.monthlyLimit - tight.spent) / 4));
    actions.push({
      text: `Tente gastar até **${brl(weekly)} por semana** em ${tight.category.toLowerCase()}.`,
      detail: `Já saiu ${brl(tight.spent)} do teto de ${brl(tight.monthlyLimit)}.`,
      tag: 'Economia',
    });
  } else {
    actions.push({
      text: 'Defina um teto para a categoria que mais pesa no mês.',
      detail: 'Limites mostram quando chegar perto de 80% do combinado.',
      tag: 'Economia',
    });
  }

  // 3. Atenção ou Dica
  if (ctx.month.balance < 0) {
    actions.push({
      text: `O mês fechou **${brl(-ctx.month.balance)} no vermelho**.`,
      detail: 'Corte o maior gasto por impulso primeiro — é o ajuste mais rápido.',
      tag: 'Atenção',
    });
  } else if (ctx.subscriptionsTotal > 0) {
    actions.push({
      text: `Suas assinaturas somam **${brl(ctx.subscriptionsTotal)}/mês** (${brl(ctx.subscriptionsTotal * 12)}/ano).`,
      detail: 'Cancelar a que você menos usa já libera dinheiro para a meta.',
      tag: 'Dica',
    });
  } else {
    actions.push({
      text: `Ainda sobram **${brl(Math.max(leftover, 0))}** no plano do mês.`,
      detail: 'Anote os gastos do dia a dia para ver para onde esse valor vai.',
      tag: 'Dica',
    });
  }

  return actions;
}

export async function generatePlan(ctx: AiContext): Promise<{ actions: AiPlanActionApi[]; source: 'gemini' | 'local' }> {
  const raw = await gemini(`Contexto financeiro do mês (JSON): ${ctxJson(ctx)}\nMonte o plano de ação.`, PLAN_SYSTEM_PROMPT);
  const parsed = raw ? parsePlan(raw) : null;
  return parsed ? { actions: parsed, source: 'gemini' } : { actions: buildLocalPlan(ctx), source: 'local' };
}

/* ---------------------------- Assistente (chat) ---------------------------- */

const norm = (s: string) => s.toLowerCase();

/** Palavras da pergunta → categoria do contexto ("pizza|ifood|mercado" → alimentacao etc.). */
const CATEGORY_WORDS: [RegExp, RegExp][] = [
  [/aliment|comida|mercado|delivery|ifood|pizza|lanche|restaurante|supermercado/i, /aliment|mercado/i],
  [/transporte|uber|99|gasolina|combustível|combustivel|ônibus|onibus|metrô|metro/i, /transport/i],
  [/saúde|saude|remédio|remedio|farmácia|farmacia|médico|medico/i, /sa[úu]de/i],
  [/lazer|cinema|jogo|game|show|bar|viagem|passeio/i, /lazer/i],
  [/educa|curso|faculdade|livro|escola/i, /educa/i],
  [/casa|aluguel|luz|energia|condomínio|condominio|internet/i, /casa|moradia/i],
  [/assinatura|netflix|spotify|streaming|prime/i, /assinatura/i],
  [/compra|roupa|shopping|loja|pessoal/i, /pessoais|compra/i],
];

/** Palavras da frase → id da categoria da transação (para o botão "Anotar esse gasto"). */
const CATEGORY_IDS: [RegExp, string][] = [
  [/aliment|comida|mercado|supermercado/i, 'alimentacao'],
  [/transporte|uber|gasolina|combust|ônibus|onibus|metrô|metro/i, 'transporte'],
  [/saúde|saude|remédio|remedio|farmácia|farmacia|médico|medico/i, 'saude'],
  [/lazer|cinema|show|bar|passeio/i, 'lazer'],
  [/curso|faculdade|livro|escola/i, 'educacao'],
  [/aluguel|luz|energia|condomínio|condominio|internet/i, 'casa'],
  [/roupa|shopping|loja/i, 'despesasPessoais'],
];

function categoryFromMessage(m: string): RegExp | null {
  return CATEGORY_WORDS.find(([re]) => re.test(m))?.[1] ?? null;
}

/** Ações práticas por intenção — independente de a resposta vir do Gemini ou do fallback. */
export function chatActionsFor(message: string, ctx: AiContext): ChatAction[] {
  const m = norm(message);
  const goalIdx = ctx.piggyBanks.findIndex((g) => g.goalAmount > g.savedAmount);
  const actions: ChatAction[] = [];

  if (/guardar|depositar|aporte|juntar|cofrinho|meta/.test(m) && goalIdx >= 0) {
    const goal = ctx.piggyBanks[goalIdx];
    if (goal.id) actions.push({ type: 'deposit-goal', label: 'Guardar R$ 50 agora', target: goal.id });
  }
  // "Anotar esse gasto" só em afirmações/pedidos — perguntas ("quanto gastei?") não levam botão.
  const isQuestion = /quanto|qual|como|posso|por que|porque/.test(m);
  const wantsTips = /economiz|gastar menos|cortar|reduzir|diminuir|poupar|dica/.test(m);
  if (!wantsTips && (/pizza|ifood|delivery|lanche|hamburg|restaurante/.test(m) || (!isQuestion && /gastei|comprei|paguei/.test(m)))) {
    // Comida vai para alimentação; o resto, para a categoria que a frase citar (ou "outros").
    const target = /pizza|ifood|delivery|lanche|hamburg|restaurante/.test(m)
      ? 'alimentacao'
      : (CATEGORY_IDS.find(([re]) => re.test(m))?.[1] ?? 'outros');
    actions.push({ type: 'log-expense', label: 'Anotar esse gasto', target });
  }
  return actions;
}

/** Respostas determinísticas do assistente (fallback): cobrem as perguntas da demo e casos comuns. */
export function buildLocalChatReply(message: string, ctx: AiContext): string {
  const m = norm(message);
  const brl = (v: number) => `R$ ${Math.round(v).toLocaleString('pt-BR')}`;
  const food = ctx.categories.find((c) => /aliment|mercado|delivery|comida/i.test(c.category));

  // "quanto gastei com/em X?" → soma real da categoria no mês
  if (/quanto gastei|gasto com|gastei em|gastei no|gastei na/.test(m)) {
    const re = categoryFromMessage(m);
    const cat = re ? ctx.categories.find((c) => re.test(c.category)) : null;
    if (cat) {
      const lim = cat.monthlyLimit > 0 ? ` do teto de ${brl(cat.monthlyLimit)}` : '';
      return `Este mês já saíram ${brl(cat.spent)} em ${cat.category.toLowerCase()}${lim}. ${cat.monthlyLimit > 0 && cat.spent / cat.monthlyLimit >= 0.8 ? 'Olho nela — passou de 80% do combinado.' : ''}`;
    }
    return `Este mês saíram ${brl(ctx.month.expense)} no total. Me diz a categoria (comida, transporte, assinatura…) que eu detalho.`;
  }

  // "qual meu maior gasto?" → top real do mês
  if (/maior gasto|gastando mais|onde mais gasto|mais pesou/.test(m)) {
    const top = ctx.topExpenses?.[0];
    if (top) return `O maior gasto do mês até agora é em ${top.category.toLowerCase()}: ${brl(top.amount)}. ${ctx.topExpenses && ctx.topExpenses.length > 1 ? `Depois vem ${ctx.topExpenses[1].category.toLowerCase()} (${brl(ctx.topExpenses[1].amount)}).` : ''}`;
    return 'Ainda não vi gastos registrados no mês — anota o primeiro na aba Transações que eu começo a acompanhar.';
  }

  // "dólar tá alto?" → cotação real do Firecrawl
  if (/dólar|dolar|cotação|cotacao|euro/.test(m)) {
    if (ctx.market) {
      const dir = ctx.market.usdChangePct >= 0 ? 'subiu' : 'caiu';
      return `O dólar está em ${brl(ctx.market.usd)} hoje e ${dir} ${Math.abs(ctx.market.usdChangePct).toFixed(1)}% na variação recente.`;
    }
    return 'Não consegui a cotação agora — o card "Mercado hoje" no Dashboard mostra o valor atualizado.';
  }

  // "netflix/spotify subiu?" → preço oficial do site (Firecrawl)
  if (/subiu|aumentou|ficou mais caro/.test(m) && ctx.subscriptions?.length) {
    const diff = ctx.subscriptions.find((s) => s.sitePrice != null && Math.abs(s.sitePrice - s.price) >= 0.5);
    if (diff?.sitePrice != null) {
      const dir = diff.sitePrice > diff.price ? `subiu para ${brl(diff.sitePrice)}` : `caiu para ${brl(diff.sitePrice)}`;
      return `Sim! No site oficial, "${diff.name}" ${dir} — você paga ${brl(diff.price)}. Vale conferir se vale manter.`;
    }
    return 'Pelos preços oficiais que consultei, suas assinaturas seguem no valor combinado. Se algo mudou na sua fatura, confere na aba Assinaturas.';
  }

  // "fim do mês / dias que faltam / quanto posso gastar por dia"
  if (/fim do mês|fim de mês|dias restantes|por dia|até o dia|receber|salário cai/.test(m)) {
    if (ctx.daysLeftInMonth != null) {
      const { balance } = ctx.month;
      const perDay = ctx.daysLeftInMonth > 0 ? balance / ctx.daysLeftInMonth : balance;
      if (balance > 0) return `Faltam ${ctx.daysLeftInMonth} dias para o mês virar e sobraram ${brl(balance)}. Dá cerca de ${brl(Math.max(perDay, 0))} por dia sem apertar.`;
      return `Faltam ${ctx.daysLeftInMonth} dias e o mês já está ${brl(-balance)} no vermelho — melhor segurar os gastos livres até a virada.`;
    }
    return 'Conta os dias até a virada do mês e divide o que sobrou — é a forma mais simples de não apertar no fim.';
  }

  // boletos vencidos com dados reais
  if (/boleto|conta vencida|vencido|atrasad/.test(m) && ctx.overdueBills?.length) {
    const b = ctx.overdueBills[0];
    return `Atenção: "${b.name}" de ${brl(b.amount)} ${b.status === 'overdue' ? 'já venceu' : 'vence hoje'} — quanto antes pagar, menos multa.`;
  }

  // "como economizar no delivery/mercado?" → dica de economia, não "pode pedir"
  if (/economiz|gastar menos|cortar|reduzir|diminuir|poupar|dica/.test(m)) {
    const re = categoryFromMessage(m);
    const cat = (re ? ctx.categories.find((c) => re.test(c.category)) : null) ?? food;
    if (cat && cat.monthlyLimit > 0) {
      const left = cat.monthlyLimit - cat.spent;
      const weekly = Math.max(0, left) / Math.max(1, Math.ceil((ctx.daysLeftInMonth ?? 7) / 7));
      return left > 0
        ? `Em ${cat.category.toLowerCase()} ainda restam ${brl(left)} do teto. Tente ficar em ${brl(weekly)} por semana e troque um pedido por comida de casa: já faz diferença.`
        : `${cat.category} já passou do teto este mês. Segure essa categoria até a virada e, no mês que vem, combine um valor por semana.`;
    }
    return 'Comece pelo que mais pesa: veja "Onde você mais gastou" nos Insights e crie um limite para essa categoria. O Paggo avisa quando chegar em 80%.';
  }

  if (/pizza|ifood|delivery|lanche|hamburg|restaurante|comer fora|pedir/.test(m)) {
    if (food && food.monthlyLimit > 0) {
      const left = food.monthlyLimit - food.spent;
      if (left <= 0) return `Melhor deixar para amanhã: o teto de ${food.category.toLowerCase()} já estourou. Se pedir, passa do combinado do mês.`;
      if (left <= 100) return `Dá, mas com cuidado: só restam ${brl(left)} no teto de ${food.category.toLowerCase()}. Que tal dividir a conta?`;
      return `Pode pedir! Ainda restam ${brl(left)} no teto de ${food.category.toLowerCase()} este mês.`;
    }
    return 'Pode pedir com tranquilidade — você ainda não definiu teto para comida. Se quiser, crie um limite na aba Limites para o Paggo te avisar antes de apertar.';
  }

  if (/meta|viagem|cofrinho|guardar|juntar|falta/.test(m)) {
    const goal = focusGoal(ctx.piggyBanks);
    if (goal) {
      const left = goal.goalAmount - goal.savedAmount;
      const title = goal.title ? ` para "${goal.title}"` : '';
      return `Faltam ${brl(left)}${title}. Você já guardou ${goal.progressPct}% — cada depósito, mesmo pequeno, encurta o caminho.`;
    }
    return 'Você ainda não tem uma meta em andamento. Que tal criar um cofrinho na aba Metas? Pode ser viagem, reserva ou o que quiser.';
  }

  if (/boleto|atrasar|vencer|luz|conta|multa/.test(m)) {
    return 'Boletos atrasados costumam ter multa e juros por dia — quanto antes pagar, menos pesa. Se estiver apertado, veja na aba Boletos qual vence primeiro e pague esse.';
  }

  if (/assinatura|netflix|spotify|streaming|prime/.test(m)) {
    if (ctx.subscriptionsTotal > 0) {
      return `Suas assinaturas somam ${brl(ctx.subscriptionsTotal)} por mês — ${brl(ctx.subscriptionsTotal * 12)} por ano. Usa todas? Cancelar uma já libera dinheiro para o cofrinho.`;
    }
    return 'Você não cadastrou assinaturas no onboarding. Se tiver alguma, vale anotar para o Paggo somar no mês.';
  }

  if (/saldo|quanto tenho|quanto sobrou|sobrou/.test(m)) {
    const { income, expense, balance } = ctx.month;
    return `Este mês entraram ${brl(income)} e saíram ${brl(expense)}. ${balance >= 0 ? `Sobraram ${brl(balance)} até agora.` : `Faltam ${brl(-balance)} para fechar no azul.`}`;
  }

  if (/economizar|guardar mais|sobrar mais|cortar/.test(m)) {
    const tight = ctx.categories.filter((c) => c.monthlyLimit > 0).sort((a, b) => b.spent / b.monthlyLimit - a.spent / a.monthlyLimit)[0];
    if (tight) return `O primeiro corte mais fácil é ${tight.category.toLowerCase()}: já saiu ${brl(tight.spent)} do teto de ${brl(tight.monthlyLimit)}. Segurar essa categoria até o fim do mês já ajuda bastante.`;
    return 'Comece olhando os gastos por impulso na aba Transações — cortar um por semana já faz diferença no fim do mês.';
  }

  return 'Posso ajudar com limites, boletos, assinaturas, metas, gastos por categoria e cotações. Tente: "Posso pedir pizza hoje?", "Quanto gastei com comida?" ou "Como está o dólar?".';
}

export async function chat(
  message: string,
  ctx: AiContext,
  history: { role: string; text: string }[] = [],
): Promise<{ reply: string; source: 'gemini' | 'local'; actions: ChatAction[] }> {
  const hist = history.slice(-6).map((h) => `${h.role === 'user' ? 'Pessoa' : 'Paggo'}: ${h.text}`).join('\n');
  const prompt = `${hist ? `${hist}\n` : ''}Pessoa: ${message}\n\nContexto financeiro (JSON, use os números quando útil): ${ctxJson(ctx)}`;
  const raw = await gemini(prompt, ASSISTANT_SYSTEM_PROMPT, 512);
  const actions = chatActionsFor(message, ctx);
  return raw
    ? { reply: raw.trim(), source: 'gemini', actions }
    : { reply: buildLocalChatReply(message, ctx), source: 'local', actions };
}
