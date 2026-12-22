import type { Messages, Msg } from '..';

/** Tela de apresentação (antes do login). */
export const welcomeMsg = {
  demoUnavailable: {
    pt: 'A demonstração não está disponível agora. Crie sua conta grátis para conhecer o app.',
    en: 'The demo is not available right now. Create your free account to try the app.',
  },
  demo: { pt: 'Ver demonstração', en: 'See the demo' },
  skip: { pt: 'Pular para o conteúdo', en: 'Skip to content' },

  // Topo
  navLabel: { pt: 'Seções da página', en: 'Page sections' },
  navFeatures: { pt: 'O que faz', en: 'What it does' },
  navHow: { pt: 'Como funciona', en: 'How it works' },
  navSecurity: { pt: 'Segurança', en: 'Security' },
  navPlans: { pt: 'Planos', en: 'Plans' },
  login: { pt: 'Entrar', en: 'Sign in' },
  signup: { pt: 'Criar conta', en: 'Sign up' },

  // Abertura
  eyebrow: { pt: 'App de finanças pessoais · grátis para começar', en: 'Personal finance app · free to start' },
  heroTitle: {
    pt: 'Seu dinheiro, <accent>simples de ver</accent> e fácil de planejar.',
    en: 'Your money, <accent>simple to see</accent> and easy to plan.',
  },
  heroText: {
    pt: 'O Paggo mostra para onde vai cada real, avisa antes das contas vencerem e ajuda você a guardar para os seus planos. Tudo em português simples, com letra grande e sem planilha.',
    en: 'Paggo shows where every real goes, reminds you before bills are due and helps you save for your plans. All in plain language, with large text and no spreadsheets.',
  },
  seeFeatures: { pt: 'Ver o que o Paggo faz', en: 'See what Paggo does' },
  heroNote: {
    pt: 'A demonstração abre uma conta de exemplo, sem cadastro.',
    en: 'The demo opens a sample account, no sign-up needed.',
  },
  floatBalance: { pt: 'Sobrou em novembro', en: 'Left over in November' },
  floatBalanceValue: { pt: 'R$ 1.240,00', en: 'R$ 1,240.00' },
  floatBalanceBadge: { pt: '▲ R$ 180 a mais que outubro', en: '▲ R$ 180 more than October' },
  floatBill: { pt: 'Conta de luz vence em 3 dias', en: 'Power bill due in 3 days' },
  floatBillValue: { pt: 'R$ 189,40', en: 'R$ 189.40' },
  floatGoal: { pt: 'Meta: Viagem', en: 'Goal: Trip' },

  // Objetivo
  missionTitle: { pt: 'Para que serve o Paggo', en: 'What Paggo is for' },
  missionText: {
    pt: 'Muita gente chega no fim do mês sem saber para onde foi o dinheiro. O Paggo nasceu para mudar isso: juntar entradas, gastos, contas e metas num só lugar e explicar tudo de um jeito que qualquer pessoa entende, dos 18 aos 80 anos.',
    en: 'Many people reach the end of the month without knowing where their money went. Paggo was made to change that: it puts income, spending, bills and goals in one place and explains everything in a way anyone can understand, from 18 to 80.',
  },
  missionPoint1: { pt: 'Entender o próprio dinheiro', en: 'Understand your own money' },
  missionPoint2: { pt: 'Não esquecer nenhuma conta', en: 'Never forget a bill' },
  missionPoint3: { pt: 'Guardar para o que importa', en: 'Save for what matters' },

  // Funcionalidades
  featuresEyebrow: { pt: 'O que o Paggo faz', en: 'What Paggo does' },
  featuresTitle: { pt: 'Tudo o que você precisa para cuidar do mês', en: 'Everything you need to manage your month' },
  featuresText: { pt: 'As mesmas abas que você vai encontrar no app, uma por uma.', en: "The same tabs you'll find in the app, one by one." },

  // Como funciona
  howEyebrow: { pt: 'Como funciona', en: 'How it works' },
  howTitle: { pt: 'Em 3 passos você já está usando', en: "In 3 steps, you're up and running" },
  importNote: {
    pt: 'Já anota seus gastos no banco? Importe o extrato e o Paggo organiza para você.',
    en: 'Your bank already tracks your spending? Import the statement and Paggo sorts it for you.',
  },

  // Acessibilidade
  a11yEyebrow: { pt: 'Para todo mundo', en: 'For everyone' },
  a11yTitle: { pt: 'Feito para ler com calma', en: 'Made to be read calmly' },
  a11yText: {
    pt: 'Palavras simples, botões grandes e nada de termo técnico. Experimente agora: estes botões já mudam esta página.',
    en: 'Simple words, big buttons and no jargon. Try it now: these buttons already change this page.',
  },

  // Segurança
  securityEyebrow: { pt: 'Segurança e LGPD', en: 'Security and privacy (LGPD)' },
  securityTitle: { pt: 'Seus dados ficam protegidos', en: 'Your data stays protected' },
  securityText: {
    pt: 'O Paggo não pede senha de banco e não movimenta o seu dinheiro. Ele só organiza o que você anota ou importa.',
    en: "Paggo never asks for your bank password and never moves your money. It only organizes what you write down or import.",
  },

  // Planos
  plansEyebrow: { pt: 'Planos', en: 'Plans' },
  plansTitle: { pt: 'Comece grátis, sem cartão', en: 'Start for free, no card needed' },
  planFree: { pt: 'Grátis', en: 'Free' },
  planFreePrice: { pt: 'R$ 0', en: 'R$ 0' },
  free1: { pt: 'Painel, lançamentos e insights', en: 'Dashboard, transactions and insights' },
  free2: { pt: 'Boletos, assinaturas e lembretes', en: 'Bills, subscriptions and reminders' },
  free3: {
    pt: 'Até {goals} metas, {limits} limites e {subs} assinaturas',
    en: 'Up to {goals} goals, {limits} limits and {subs} subscriptions',
  },
  free4: { pt: 'Plano da IA uma vez por mês', en: 'AI plan once a month' },
  soon: { pt: 'em breve', en: 'coming soon' },
  perMonth: { pt: 'por mês', en: 'per month' },
  premium1: { pt: 'Tudo o que o plano grátis tem', en: 'Everything in the free plan' },
  premium2: { pt: 'Gráfico do ano inteiro', en: 'Chart for the whole year' },
  premium3: { pt: 'Metas, limites e assinaturas sem teto', en: 'Unlimited goals, limits and subscriptions' },
  premium4: { pt: 'Mais planos e conversas com a IA', en: 'More plans and chats with the AI' },

  // Chamada final
  finalTitle: { pt: 'Pronto para ver o seu dinheiro com outros olhos?', en: 'Ready to see your money in a new light?' },
  finalText: {
    pt: 'Veja o Paggo funcionando com uma conta de exemplo. Para criar a sua, use o botão lá em cima. É grátis.',
    en: "See Paggo in action with a sample account. To create your own, use the button at the top. It's free.",
  },
  backToTop: { pt: 'Voltar ao início', en: 'Back to top' },
  footer: { pt: 'Paggo · Somente maiores de 18 anos', en: 'Paggo · For adults 18 and over only' },
} satisfies Messages;

/** Um item com título, texto e (opcional) tópicos. */
export interface FeatureText {
  title: Msg;
  text: Msg;
  points?: Msg[];
}

/** O que o Paggo faz, aba por aba (os mesmos nomes do menu do app). */
export const welcomeFeatures = {
  dashboard: {
    title: { pt: 'Painel do mês', en: 'Monthly dashboard' },
    text: {
      pt: 'Abra o app e veja na hora quanto entrou, quanto saiu e quanto sobrou.',
      en: 'Open the app and instantly see how much came in, how much went out and how much is left.',
    },
    points: [
      { pt: 'Saldo do mês comparado com o anterior', en: "This month's balance compared with last month" },
      { pt: 'Quanto da renda você está guardando', en: 'How much of your income you are saving' },
      { pt: 'Contas a vencer na mesma tela', en: 'Upcoming bills on the same screen' },
    ],
  },
  transactions: {
    title: { pt: 'Lançamentos', en: 'Transactions' },
    text: {
      pt: 'Anote um gasto em poucos toques. O Paggo já sugere a categoria pelo nome.',
      en: 'Add an expense in a few taps. Paggo suggests the category from the name.',
    },
    points: [
      { pt: 'Registro rápido de entradas e saídas', en: 'Quick entry of income and expenses' },
      { pt: 'Importa o extrato do banco (OFX ou CSV)', en: 'Imports your bank statement (OFX or CSV)' },
      { pt: 'Busca e filtros por mês e categoria', en: 'Search and filters by month and category' },
    ],
  },
  limits: {
    title: { pt: 'Limites por categoria', en: 'Limits by category' },
    text: {
      pt: 'Combine quanto quer gastar com comida, lazer, transporte… e acompanhe pela barra.',
      en: 'Decide how much you want to spend on food, fun, transport… and follow it on the bar.',
    },
    points: [
      { pt: 'Aviso quando chega em 80% do limite', en: 'A warning when you reach 80% of the limit' },
      { pt: 'Quanto ainda dá para gastar por dia', en: 'How much you can still spend per day' },
      { pt: 'Dica para mover sobra de uma categoria para outra', en: 'Tips to move leftover money from one category to another' },
    ],
  },
  bills: {
    title: { pt: 'Boletos e assinaturas', en: 'Bills and subscriptions' },
    text: {
      pt: 'Luz, água, aluguel, streaming: tudo que chega todo mês, num só lugar.',
      en: 'Power, water, rent, streaming: everything that comes every month, in one place.',
    },
    points: [
      { pt: 'Calendário com os dias de vencimento', en: 'A calendar with the due dates' },
      { pt: 'Lembrete no sino 3 dias antes', en: 'A reminder on the bell 3 days before' },
      { pt: 'Avisa quando há plano oficial mais barato', en: "Tells you when there's a cheaper official plan" },
    ],
  },
  goals: {
    title: { pt: 'Metas e cofrinhos', en: 'Goals and piggy banks' },
    text: {
      pt: 'Junte dinheiro para a viagem, a reserva de emergência ou o carro novo.',
      en: 'Save up for a trip, an emergency fund or a new car.',
    },
    points: [
      { pt: 'Quanto guardar por mês para chegar no prazo', en: 'How much to save each month to reach it on time' },
      { pt: 'Depósitos e retiradas com histórico', en: 'Deposits and withdrawals with history' },
      { pt: 'Metas concluídas ficam guardadas', en: 'Finished goals are kept' },
    ],
  },
  insights: {
    title: { pt: 'Insights', en: 'Insights' },
    text: {
      pt: 'Um resumo do mês em palavras simples, sem gráfico difícil de entender.',
      en: 'A summary of your month in simple words, with no hard-to-read charts.',
    },
    points: [
      { pt: 'O que merece atenção agora', en: 'What needs your attention now' },
      { pt: 'Onde você mais gastou', en: 'Where you spent the most' },
      { pt: 'Comparação com o mês passado', en: 'Comparison with last month' },
    ],
  },
  assistant: {
    title: { pt: 'Assistente com IA', en: 'AI assistant' },
    text: {
      pt: 'Pergunte do seu jeito, como "dá para guardar R$ 200 este mês?", e receba uma resposta clara.',
      en: 'Ask in your own words, like "can I save R$ 200 this month?", and get a clear answer.',
    },
    points: [
      { pt: 'Plano do mês com 3 ações práticas', en: 'A monthly plan with 3 practical actions' },
      { pt: 'Conversa em português simples', en: 'Chats in plain language' },
      { pt: 'Usa os seus números, não exemplos genéricos', en: 'Uses your numbers, not generic examples' },
    ],
  },
  market: {
    title: { pt: 'Mercado hoje', en: 'Market today' },
    text: {
      pt: 'Dólar, euro e notícias de economia no painel, para decidir com informação.',
      en: 'Dollar, euro and economy news on the dashboard, so you decide with facts.',
    },
    points: [
      { pt: 'Cotações atualizadas durante o dia', en: 'Exchange rates updated during the day' },
      { pt: 'Dicas de finanças para o dia a dia', en: 'Everyday money tips' },
      { pt: 'Tudo sem sair do app', en: 'All without leaving the app' },
    ],
  },
} satisfies Record<string, FeatureText>;

/** Como funciona: 3 passos. */
export const welcomeSteps = {
  account: {
    title: { pt: 'Crie sua conta', en: 'Create your account' },
    text: {
      pt: 'Leva cerca de 1 minuto: e-mail, senha e alguns dados básicos.',
      en: 'It takes about 1 minute: email, password and a few basic details.',
    },
  },
  month: {
    title: { pt: 'Conte sobre o seu mês', en: 'Tell us about your month' },
    text: {
      pt: 'Renda, contas fixas, limites e uma meta. Pode pular o que quiser.',
      en: 'Income, fixed bills, limits and a goal. You can skip anything you like.',
    },
  },
  plan: {
    title: { pt: 'Acompanhe e receba o plano', en: 'Follow along and get your plan' },
    text: {
      pt: 'O painel se monta sozinho e a IA sugere os próximos passos.',
      en: 'The dashboard builds itself and the AI suggests the next steps.',
    },
  },
} satisfies Record<string, FeatureText>;

/** Acessibilidade: 4 cartões. */
export const welcomeA11y = {
  bigText: {
    title: { pt: 'Letra maior', en: 'Larger text' },
    text: { pt: 'Botões A− e A+ em todas as telas.', en: 'A− and A+ buttons on every screen.' },
  },
  contrast: {
    title: { pt: 'Alto contraste', en: 'High contrast' },
    text: { pt: 'Cores fortes para quem enxerga pouco.', en: 'Strong colors for people with low vision.' },
  },
  colorBlind: {
    title: { pt: 'Cores para daltonismo', en: 'Colors for color blindness' },
    text: { pt: 'Paletas para vermelho/verde e azul/amarelo.', en: 'Palettes for red/green and blue/yellow.' },
  },
  dark: {
    title: { pt: 'Modo escuro', en: 'Dark mode' },
    text: { pt: 'Mais conforto para os olhos à noite.', en: 'Easier on the eyes at night.' },
  },
} satisfies Record<string, FeatureText>;

/** Segurança: 3 itens. */
export const welcomeSecurity = {
  encrypted: {
    title: { pt: 'CPF e nascimento criptografados', en: 'CPF and date of birth encrypted' },
    text: {
      pt: 'Ficam guardados embaralhados no banco, nunca em texto aberto.',
      en: 'They are stored scrambled in the database, never as plain text.',
    },
  },
  session: {
    title: { pt: 'Sessão protegida', en: 'Protected session' },
    text: {
      pt: 'O acesso à sua conta fica num cookie seguro, fora do alcance de outros sites.',
      en: 'Access to your account is kept in a secure cookie, out of reach of other websites.',
    },
  },
  yourData: {
    title: { pt: 'Seus dados, sua decisão', en: 'Your data, your choice' },
    text: {
      pt: 'Você pode excluir a conta e tudo o que guardou, quando quiser (LGPD).',
      en: 'You can delete your account and everything you saved, whenever you want (LGPD).',
    },
  },
} satisfies Record<string, FeatureText>;
