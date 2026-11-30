import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import type { IconType } from 'react-icons';
import { LuCrown, LuLightbulb, LuPlus, LuReceipt, LuSparkles, LuTarget, LuTriangleAlert, LuWallet } from 'react-icons/lu';
import { GoArrowRight } from 'react-icons/go';
import { FaAmazon, FaQuestion } from 'react-icons/fa6';
import { PiStudentBold } from 'react-icons/pi';
import { IoWaterOutline } from 'react-icons/io5';
import { TbWorld } from 'react-icons/tb';
import { SiNetflix, SiSpotify } from 'react-icons/si';
import { useAuth } from '../../context/AuthContext';
import { useFinance, useMonthFinance } from '../../context/FinanceContext';
import { useGoals } from '../../hooks/useGoals';
import { useBillPayment } from '../../hooks/useBillPayment';
import { ALL_CATEGORIES } from '../../data/transactionCategories';
import { CHART_MONTHS, PREMIUM_PRICE, userPlan } from '../../data/plans';
import { buildLimitRows } from '../Transactions/limitUtils';
import type { AiPlanAction, FixedBillItem } from '../../types/auth';
import { AiPlanModal } from '../../components/ai/AiPlanModal';
import { buildAiUiContext, fetchAiPlan, suggestedSaving } from '../../services/aiService';
import { apiRequest, readAuthToken } from '../../services/apiClient';
import { sendEmailVerificationRemote, verifyEmailRemote } from '../../services/authService';
import { isDemoSession } from '../../services/apiClient';
import { brl, pct, signedBrl } from '../../utils/format';
import { SAVINGS_TARGET } from '../../data/financeSummary';
import { MONTHS_LOWER, parseIsoMonth } from '../../utils/dates';
import { Pill } from '../../components/finance/Pill';
import { BalanceDelta, ExpenseCard, IncomeCard } from '../../components/finance/MonthCards';
import { fade } from '../../components/animations/fade';
import { seriesColor } from '../../utils/palette';
import type { PaletteId } from '../../types/prefs';
import styles from './Dashboard.module.css';


function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

/** Ícone da categoria (o mesmo da tela de Transações). */
const categoryIcon = (id: string): IconType => ALL_CATEGORIES.find((c) => c.id === id)?.icon ?? FaQuestion;

function billIcon(title: string): { icon: IconType; color: string; tone: string } {
  const t = title.toLowerCase();
  if (t.includes('faculdade') || t.includes('estudo') || t.includes('escola')) return { icon: PiStudentBold, color: '#dc2626', tone: 'red' };
  if (t.includes('internet') || t.includes('fibra') || t.includes('wifi')) return { icon: TbWorld, color: '#2563eb', tone: 'blue' };
  if (t.includes('luz') || t.includes('energia') || t.includes('enel')) return { icon: LuLightbulb, color: '#eab308', tone: 'yellow' };
  if (t.includes('água') || t.includes('agua') || t.includes('saneamento')) return { icon: IoWaterOutline, color: '#14b8a6', tone: 'teal' };
  return { icon: LuReceipt, color: '#8b5cf6', tone: 'purple' };
}

const SUB_ICONS: Record<string, { icon: IconType; color: string }> = {
  netflix: { icon: SiNetflix, color: '#e50914' },
  spotify: { icon: SiSpotify, color: '#1db954' },
  amazon: { icon: FaAmazon, color: '#ff9900' },
};

/** Selo do boleto calculado pelo dia de vencimento (o mesmo do GET /bills). */
function billStatusText(bill: FixedBillItem) {
  const thisMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
  if (bill.paidMonth === thisMonth) return { days: 0, text: 'Pago ✓', cls: styles.textOk };
  const days = bill.dueDay - new Date().getDate();
  if (days < 0) return { days, text: `Vencido há ${-days} ${days === -1 ? 'dia' : 'dias'}`, cls: styles.textBad };
  if (days === 0) return { days, text: 'Vence hoje', cls: styles.textWarn };
  if (days <= 5) return { days, text: `Vence em ${days} ${days === 1 ? 'dia' : 'dias'}`, cls: styles.textWarn };
  return { days, text: `Vence dia ${String(bill.dueDay).padStart(2, '0')}`, cls: '' };
}

const GOAL_COLORS = ['#7c3aed', '#22c55e', '#f59e0b', '#3b82f6', '#ec4899'];

/**
 * Página principal. As cores dos gráficos seguem a paleta escolhida no onboarding
 * (passo 2: padrão, vermelho e verde, azul e amarelo, alto contraste).
 */
export function Dashboard({
  month,
  palette = 'padrao',
  dark = false,
  onNewTransaction,
  onOpenLimits,
  onOpenGoals,
  onOpenBills,
}: {
  month: string;
  palette?: PaletteId;
  dark?: boolean;
  /** "Nova transação" abre a tela de Transações. */
  onNewTransaction?: () => void;
  /** "Ver todos" do cartão de limites abre Transações na aba "Limites do mês". */
  onOpenLimits?: () => void;
  /** "Ver todos" dos boletos e das assinaturas abre Transações na aba "Boletos e assinaturas". */
  onOpenBills?: () => void;
  /** "Nova meta", "Criar novo cofrinho" e os cofrinhos abrem a aba Metas. */
  onOpenGoals?: () => void;
}) {
  const [ringStart, ringEnd] =
    palette === 'padrao' ? ['#7c3aed', '#e879f9'] : [seriesColor(palette, dark, 0, ''), seriesColor(palette, dark, 0, '')];
  const { user } = useAuth();
  const { fixedBills, subscriptions } = useFinance();
  const setBillPaid = useBillPayment();
  // "Pedir plano à IA": abre a janela e busca as 3 ações (API ou plano local com os mesmos números)
  const [aiPlan, setAiPlan] = useState<{ actions: AiPlanAction[]; loading: boolean; blocked?: string } | null>(null);
  // Cofrinhos: os mesmos dados (e contas) da aba Metas
  const { totals: goalTotals, canCreate: canCreateGoal } = useGoals(month);
  // Gráfico de evolução: últimos 3 meses no plano grátis, o ano todo no Premium
  const plan = userPlan(user);
  const chartMonths = CHART_MONTHS[plan];
  // Entradas, saídas, saldo, limites e gráfico vêm das transações (as mesmas da tela de Transações)
  const summary = useMonthFinance(month, chartMonths);
  const { balance: currentBalance, savingsRate, categoryBudgets, series } = summary;

  // Dados de mercado via Firecrawl (cache 30min no backend; falhas somem sem quebrar a tela)
  const [quotes, setQuotes] = useState<{ code: string; label: string; price: number; changePct: number }[]>([]);
  // Preço atual no site oficial por serviço: { spotify: { 'Universitário': 12.9, ... }, ... }
  const [subPrices, setSubPrices] = useState<Record<string, Record<string, number>>>({});
  // Manchetes de economia (Firecrawl) ou dicas locais quando o scraping falha
  const [news, setNews] = useState<{ items: { kind: 'noticia' | 'dica'; title: string; url?: string }[]; source: string }>({
    items: [],
    source: 'local',
  });
  useEffect(() => {
    if (!readAuthToken()) return;
    let active = true;
    apiRequest<{ quotes: { code: string; label: string; price: number; changePct: number }[] }>('/market/quotes')
      .then((res) => {
        if (active) setQuotes(res.quotes);
      })
      .catch(() => {});
    apiRequest<{
      services: { service: string; plans: { name: string; price: number }[] }[];
    }>('/market/subscriptions')
      .then((res) => {
        if (!active) return;
        const map: Record<string, Record<string, number>> = {};
        for (const s of res.services) map[s.service] = Object.fromEntries(s.plans.map((p) => [p.name, p.price]));
        setSubPrices(map);
      })
      .catch(() => {});
    apiRequest<{ items: { kind: 'noticia' | 'dica'; title: string; url?: string }[]; source: string }>('/market/news')
      .then((res) => {
        if (active) setNews(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const firstName = user?.name ? user.name.split(' ')[0] : 'Visitante';

  // Evolução do saldo nos últimos meses, terminando no mês escolhido no topo
  const chartData = series.map((m) => ({ mes: m.label, saldo: m.saldo }));

  const topCategories = [...categoryBudgets]
    .filter((c) => c.limit > 0)
    .sort((a, b) => b.spent / b.limit - a.spent / a.limit)
    .slice(0, 5);

  // Alerta do topo: categorias que passaram de 80% do teto (warn) ou estouraram (bad) — Slide 1 e 4
  const limitAlerts = buildLimitRows(categoryBudgets).filter((r) => r.status !== 'ok');

  // Boletos do mais urgente (vencido há mais dias) ao mais distante
  const bills = [...fixedBills]
    .sort((a, b) => billStatusText(a).days - billStatusText(b).days)
    .slice(0, 4);
  const subsTotal = subscriptions.reduce((acc, s) => acc + (s.price || 0), 0);

  // Insight: a meta mais próxima de terminar com o valor semanal sugerido
  const focusGoal = [...goalTotals.active].sort((a, b) => a.left - b.left)[0];
  // Meta sem prazo: 10% da renda por mês, a mesma sugestão do plano da IA
  const noDeadlineSaving = focusGoal ? suggestedSaving(focusGoal.left, summary.totalIn) : 0;
  const monthsToGoal = noDeadlineSaving > 0 ? Math.ceil(focusGoal!.left / noDeadlineSaving) : 0;
  // Com prazo, o insight usa o mesmo valor por mês da tela de Metas e do plano da IA
  const focusDeadline = focusGoal?.deadline ? parseIsoMonth(focusGoal.deadline) : null;

  const monthName = month.split(' ')[0].toLowerCase();

  const askPlan = () => {
    const ui = buildAiUiContext({
      income: summary.totalIn,
      expense: summary.totalOut,
      budgets: categoryBudgets,
      subscriptionsTotal: subsTotal,
      goal: focusGoal
        ? { title: focusGoal.title, left: focusGoal.left, progress: focusGoal.progress, perMonth: focusGoal.perMonth }
        : null,
    });
    setAiPlan({ actions: [], loading: true });
    void fetchAiPlan(ui).then((res) =>
      setAiPlan((p) => (p ? { actions: res.actions, loading: false, blocked: res.blocked } : p)),
    );
  };

  // Banner suave de confirmação de e-mail (contas criadas por e-mail não verificadas)
  const [verifyState, setVerifyState] = useState<'idle' | 'sent' | 'done'>('idle');

  // Chegou pelo link do e-mail antes de logar (?verify=): o AuthPage guardou o
  // ticket e aqui, já autenticado, concluímos a confirmação.
  useEffect(() => {
    const pending = sessionStorage.getItem('paggo:pending-verify');
    if (!pending) return;
    sessionStorage.removeItem('paggo:pending-verify');
    void verifyEmailRemote(pending)
      .then(() => setVerifyState('done'))
      .catch(() => {});
  }, []);
  const verifyEmail = async () => {
    try {
      const token = await sendEmailVerificationRemote();
      setVerifyState('sent');
      // Dev/teste: o ticket volta no corpo e confirmamos na hora; em produção
      // o link chega por e-mail e a verificação acontece ao clicar.
      if (token) {
        await verifyEmailRemote(token);
        setVerifyState('done');
      }
    } catch {
      /* banner some no próximo carregamento se a API falhar */
    }
  };

  return (
    <main className={styles.main}>
      {user && !isDemoSession() && user.provider === 'email' && user.emailVerified === false && verifyState !== 'done' && (
        <div className={styles.verifyBanner} role="status">
          Confirme seu e-mail para proteger a conta.
          {verifyState === 'sent' ? (
            <span> Link enviado — confira sua caixa de entrada.</span>
          ) : (
            <button type="button" className={styles.verifyBtn} onClick={verifyEmail}>
              Confirmar e-mail
            </button>
          )}
        </div>
      )}
      <motion.section {...fade(0)} className={styles.hello}>
        <div>
          <h1 className={styles.title}>
            {greeting()}, {firstName}
          </h1>
          <p className={styles.subtitle}>Sistema inteligente de análise financeira · {monthName}, num relance.</p>
        </div>
        <div className={styles.cta}>
          <button type="button" className={styles.btnSecondary} onClick={onNewTransaction}>
            <LuPlus size={17} /> Nova transação
          </button>
          <button type="button" className={styles.btnPrimary} onClick={askPlan}>
            <LuSparkles size={17} /> Pedir plano à IA
          </button>
        </div>
      </motion.section>

      {/* Alerta de limite: card destacado no topo quando uma categoria passa de 80% do teto */}
      {limitAlerts.length > 0 && (
        <motion.section {...fade(0)} className={styles.alerts} role="alert" aria-live="polite">
          {limitAlerts.slice(0, 3).map((a) => (
            <button
              key={a.id}
              type="button"
              className={`${styles.alertCard} ${a.status === 'bad' ? styles.alertBad : ''}`}
              onClick={onOpenLimits}
              title="Ver os limites do mês"
            >
              <LuTriangleAlert size={18} aria-hidden="true" />
              <span>
                <b>{a.label}</b>{' '}
                {a.status === 'bad'
                  ? `estourou o limite (Passou ${brl(-a.left, 0)})`
                  : `passou de 80% do limite (Sobrou ${brl(a.left, 0)})`}
              </span>
              <GoArrowRight size={15} aria-hidden="true" />
            </button>
          ))}
          {limitAlerts.length > 3 && (
            <button type="button" className={styles.alertMore} onClick={onOpenLimits}>
              +{limitAlerts.length - 3} {limitAlerts.length - 3 === 1 ? 'categoria' : 'categorias'}
            </button>
          )}
        </motion.section>
      )}

      <section className={styles.bento}>
        {/* Saldo + evolução */}
        <motion.article {...fade(1)} className={styles.balance}>
          <span className={styles.balanceLabel}>
            <LuWallet size={17} /> Saldo do mês
          </span>
          <strong className={styles.balanceValue}>{signedBrl(currentBalance)}</strong>
          <div className={styles.chips}>
            <BalanceDelta summary={summary} />
            <Pill tone="hero">Sobrou {pct(savingsRate)} da renda</Pill>
            {plan === 'free' && (
              <Pill tone="hero" title={`No Premium (${PREMIUM_PRICE}/mês) o gráfico mostra os últimos 12 meses`}>
                <LuCrown size={13} aria-hidden="true" /> Ano todo no Premium
              </Pill>
            )}
          </div>
          <div className={styles.balanceChart}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 10, right: 8, left: 8, bottom: 0 }}>
                <defs>
                  <linearGradient id="paggoBalance" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor="#fff" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#fff" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="mes"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'rgba(255,255,255,0.75)', fontSize: 12 }}
                  // 12 meses no celular não cabem: o Recharts esconde alguns rótulos para não encavalar
                  interval={chartData.length > 6 ? 'preserveStartEnd' : 0}
                  minTickGap={12}
                  padding={{ left: 14, right: 14 }}
                />
                <Tooltip
                  cursor={{ stroke: 'rgba(255,255,255,0.5)', strokeDasharray: '4 4' }}
                  formatter={(v) => [brl(Number(v)), 'Saldo']}
                  contentStyle={{ borderRadius: 12, border: 'none', background: '#17122b', color: '#fff', fontSize: 13 }}
                  labelStyle={{ color: '#c4b5fd', fontWeight: 700 }}
                  itemStyle={{ color: '#fff' }}
                />
                <Area type="monotone" dataKey="saldo" stroke="#fff" strokeWidth={3} fill="url(#paggoBalance)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </motion.article>

        {/* Entrou e Saiu: os mesmos cartões da tela de Transações */}
        <IncomeCard summary={summary} className={styles.kpi} motionProps={fade(2)} />
        <ExpenseCard summary={summary} className={styles.kpi} motionProps={fade(3)} />

        {/* Taxa de economia */}
        <motion.article {...fade(4)} className={`${styles.card} ${styles.savings}`}>
          <div className={styles.savingsInner}>
            <div className={styles.ring}>
              <svg viewBox="0 0 36 36" aria-hidden="true">
                <defs>
                  <linearGradient id="paggoRing">
                    <stop offset="0" stopColor={ringStart} />
                    <stop offset="1" stopColor={ringEnd} />
                  </linearGradient>
                </defs>
                <circle cx="18" cy="18" r="15.9" fill="none" stroke="var(--track)" strokeWidth="3.6" />
                <circle
                  cx="18"
                  cy="18"
                  r="15.9"
                  fill="none"
                  stroke="url(#paggoRing)"
                  strokeWidth="3.6"
                  strokeLinecap="round"
                  // Mês no vermelho (taxa negativa): anel vazio em vez de um traço inválido
                  strokeDasharray={`${Math.min(100, Math.max(0, savingsRate * 100))} 100`}
                />
              </svg>
              <b>
                {savingsRate < 0 ? '−' : ''}
                {pct(savingsRate)}
              </b>
            </div>
            <div className={styles.savingsBody}>
              <span className={styles.savingsLabel}>
                <LuTarget size={16} /> Taxa de economia
              </span>
              <p className={styles.savingsText}>
                Meta: <b>{pct(SAVINGS_TARGET)}</b>.{' '}
                {savingsRate < 0 ? (
                  <>
                    Saiu <b className={styles.textBad}>mais do que entrou</b> neste mês.
                  </>
                ) : savingsRate >= SAVINGS_TARGET ? (
                  <>
                    Você está <b className={styles.textOk}>acima da meta</b>.
                  </>
                ) : (
                  <>
                    Faltam <b className={styles.textWarn}>{pct(SAVINGS_TARGET - savingsRate)}</b> para chegar lá.
                  </>
                )}
              </p>
            </div>
          </div>
        </motion.article>

        {/* Insight da IA */}
        <motion.article {...fade(5)} className={`${styles.card} ${styles.insight}`}>
          <span className={styles.insightTag}>
            <LuSparkles size={15} /> INSIGHT DA IA
          </span>
          {focusGoal && focusGoal.perMonth > 0 && focusDeadline ? (
            <p>
              Guardando <b>{brl(focusGoal.perMonth, 0)}</b> por mês, o cofrinho <b>{focusGoal.title}</b> fica completo em{' '}
              <b>
                {MONTHS_LOWER[focusDeadline.m]} de {focusDeadline.y}
              </b>
              .
            </p>
          ) : focusGoal ? (
            <p>
              Se guardar <b>{brl(noDeadlineSaving, 0)}</b> por mês, o cofrinho <b>{focusGoal.title}</b> fica completo em{' '}
              <b>
                {monthsToGoal} {monthsToGoal === 1 ? 'mês' : 'meses'}
              </b>
              .
            </p>
          ) : (
            <p>Todos os seus cofrinhos estão completos. Que tal criar uma nova meta?</p>
          )}
          <button type="button" className={styles.insightBtn}>
            Criar lembrete
          </button>
        </motion.article>

        {/* Mercado hoje: cotações via Firecrawl (cache 30min no backend) */}
        {quotes.length > 0 && (
          <motion.article {...fade(5)} className={`${styles.card} ${styles.insight}`}>
            <span className={styles.insightTag}>
              <TbWorld size={15} /> MERCADO HOJE
            </span>
            <ul className={styles.quoteList}>
              {quotes.map((q) => (
                <li key={q.code}>
                  <span>{q.label}</span>
                  <b>{brl(q.price, 2)}</b>
                  <small className={q.changePct >= 0 ? styles.textOk : styles.textWarn}>
                    {q.changePct >= 0 ? '▲' : '▼'} {Math.abs(q.changePct).toFixed(1)}%
                  </small>
                </li>
              ))}
            </ul>
          </motion.article>
        )}

        {/* Limites por categoria */}
        <motion.article {...fade(6)} className={`${styles.card} ${styles.listCard}`}>
          <header className={styles.cardHead}>
            <h3>Limites por categoria</h3>
            <button type="button" className={styles.link} onClick={onOpenLimits}>
              Ver todos <GoArrowRight size={14} />
            </button>
          </header>
          {topCategories.map((c, i) => {
            const color = seriesColor(palette, dark, i, c.color);
            const Icon = categoryIcon(c.id);
            const used = c.limit ? c.spent / c.limit : 0;
            return (
              <div key={c.id} className={styles.cat}>
                <div className={styles.catHead}>
                  <span>
                    <Icon size={15} color={color} /> {c.name}
                  </span>
                  <small>{pct(used)}</small>
                </div>
                <div className={styles.bar} title={`${brl(c.spent)} de ${brl(c.limit)}`}>
                  <span style={{ width: `${Math.min(100, used * 100)}%`, background: color }} />
                </div>
              </div>
            );
          })}
        </motion.article>

        {/* Cofrinhos */}
        <motion.article {...fade(7)} className={`${styles.card} ${styles.listCard}`}>
          <header className={styles.cardHead}>
            <h3>Cofrinhos</h3>
            <button type="button" className={styles.link} onClick={onOpenGoals}>
              <LuPlus size={14} /> Nova meta
            </button>
          </header>
          {goalTotals.active.slice(0, 3).map((g, i) => {
            const Icon = g.type.icon;
            const color = seriesColor(palette, dark, i, g.color || GOAL_COLORS[i % GOAL_COLORS.length]);
            return (
              <button key={g.id} type="button" className={`${styles.row} ${styles.rowButton}`} onClick={onOpenGoals}>
                <span className={styles.rowIcon} style={{ background: `${color}1f` }}>
                  <Icon size={19} color={color} />
                </span>
                <div className={styles.rowText}>
                  {g.title}
                  <small>
                    {brl(g.saved, 0)} de {g.target.toLocaleString('pt-BR')}
                  </small>
                </div>
                <span className={styles.rowValue} style={{ color }}>
                  {pct(g.progress)}
                </span>
              </button>
            );
          })}
          {goalTotals.active.length < 4 && (
            <button type="button" className={`${styles.row} ${styles.rowButton} ${styles.newRow}`} onClick={onOpenGoals}>
              <span className={`${styles.rowIcon} ${styles.toneSoft}`}>
                <LuPlus size={17} color="#7c3aed" />
              </span>
              <div className={`${styles.rowText} ${styles.muted}`}>
                {canCreateGoal ? 'Criar novo cofrinho' : 'Mais cofrinhos no Premium'}
                <small>Ex.: carro, curso, casamento</small>
              </div>
            </button>
          )}
        </motion.article>

        {/* Boletos */}
        <motion.article {...fade(8)} className={`${styles.card} ${styles.listCard}`}>
          <header className={styles.cardHead}>
            <h3>Boletos a vencer</h3>
            <button type="button" className={styles.link} onClick={onOpenBills}>
              Ver todos <GoArrowRight size={14} />
            </button>
          </header>
          {bills.length === 0 && <p className={styles.empty}>Nenhum boleto cadastrado.</p>}
          {bills.map((b) => {
            const { icon: Icon, color } = billIcon(b.title);
            const status = billStatusText(b);
            const thisMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
            const paid = b.paidMonth === thisMonth;
            return (
              <div key={b.id} className={styles.row}>
                <span className={styles.rowIcon} style={{ background: `${color}1f` }}>
                  <Icon size={18} color={color} />
                </span>
                <div className={styles.rowText}>
                  {b.title}
                  <small className={status.cls}>{status.text}</small>
                </div>
                <span className={styles.rowValue}>{brl(b.value)}</span>
                <button
                  type="button"
                  className={`${styles.paidBtn} ${paid ? styles.paidBtnDone : ''}`}
                  aria-pressed={paid}
                  title={paid ? 'Desmarcar pagamento' : 'Marcar como pago'}
                  onClick={() => setBillPaid(b, thisMonth, !paid)}
                >
                  {paid ? 'Pago' : 'Pagar'}
                </button>
              </div>
            );
          })}
        </motion.article>

        {/* Assinaturas */}
        <motion.article {...fade(9)} className={`${styles.card} ${styles.listCard}`}>
          <header className={styles.cardHead}>
            <h3>Assinaturas</h3>
            <button type="button" className={styles.link} onClick={onOpenBills}>
              {brl(subsTotal)}/mês <GoArrowRight size={14} />
            </button>
          </header>
          <div className={styles.subs}>
            {subscriptions.slice(0, 3).map((s) => {
              const meta = SUB_ICONS[s.service] || { icon: LuSparkles, color: s.color || '#7c3aed' };
              const Icon = meta.icon;
              // Casa o plano pelo nome ("Netflix com anúncios" → "Padrão com anúncios")
              const sitePlans = subPrices[s.service];
              const sitePrice = sitePlans
                ? Object.entries(sitePlans).find(([plan]) =>
                    plan
                      .split(' ')
                      .some((w) => w.length >= 4 && s.name.toLowerCase().includes(w.toLowerCase())),
                  )?.[1]
                : undefined;
              return (
                <div key={s.id} className={styles.sub}>
                  <span className={styles.subLogo}>
                    <Icon size={20} color={meta.color} />
                  </span>
                  <b>{s.name.split(' ')[0]}</b>
                  <small>{brl(s.price)}</small>
                  {sitePrice != null && sitePrice !== s.price && (
                    <small
                      className={`${styles.sitePrice} ${sitePrice > s.price ? styles.textWarn : styles.textOk}`}
                      title={`Preço atual no site oficial: ${brl(sitePrice)}`}
                    >
                      site {brl(sitePrice)}
                    </small>
                  )}
                </div>
              );
            })}
          </div>
          <div className={styles.row}>
            <span className={styles.rowIcon} style={{ background: '#eab3081f' }}>
              <LuSparkles size={17} color="#eab308" />
            </span>
            <div className={`${styles.rowText} ${styles.tip}`}>
              Suas assinaturas somam {brl(subsTotal * 12, 0)} por ano. Revise as que você não usa.
            </div>
          </div>
        </motion.article>

        {/* Notícias & dicas: manchetes via Firecrawl; sem rede, cai para dicas educativas */}
        {news.items.length > 0 && (
          <motion.article {...fade(10)} className={`${styles.card} ${styles.listCard}`}>
            <header className={styles.cardHead}>
              <h3>{news.source === 'firecrawl' ? 'Notícias de economia' : 'Dicas'}</h3>
            </header>
            <ul className={styles.newsList}>
              {news.items.slice(0, 4).map((item, i) => (
                <li key={i}>
                  <LuLightbulb size={14} aria-hidden="true" />
                  {item.url ? (
                    <a href={item.url} target="_blank" rel="noreferrer">
                      {item.title}
                    </a>
                  ) : (
                    <span>{item.title}</span>
                  )}
                </li>
              ))}
            </ul>
          </motion.article>
        )}
      </section>

      {aiPlan && <AiPlanModal actions={aiPlan.actions} loading={aiPlan.loading} blocked={aiPlan.blocked} onClose={() => setAiPlan(null)} />}
    </main>
  );
}
