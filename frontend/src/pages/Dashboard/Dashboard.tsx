import { useState } from 'react';
import { motion } from 'motion/react';
import { LuPlus, LuSparkles, LuTriangleAlert } from 'react-icons/lu';
import { GoArrowRight } from 'react-icons/go';
import { useAuth } from '../../context/AuthContext';
import { useFinance, useMonthFinance } from '../../context/FinanceContext';
import { useGoals } from '../../hooks/useGoals';
import { CHART_MONTHS, userPlan } from '../../data/plans';
import { buildLimitRows } from '../Transactions/limitUtils';
import type { AiPlanAction } from '../../types/auth';
import { AiPlanModal } from '../../components/ai/AiPlanModal';
import { buildAiUiContext, fetchAiPlan } from '../../services/aiService';
import { brl } from '../../utils/format';
import { ExpenseCard, IncomeCard } from '../../components/finance/MonthCards';
import { fade } from '../../components/animations/fade';
import { Button } from '../../components/ui/Button';
import type { PaletteId } from '../../types/prefs';
import { WelcomeCard } from './WelcomeCard';
import { greeting } from './dashboardUtils';
import { VerifyEmailBanner } from './components/VerifyEmailBanner';
import { BalanceCard } from './components/BalanceCard';
import { SavingsCard } from './components/SavingsCard';
import { InsightCard } from './components/InsightCard';
import { LimitsCard } from './components/LimitsCard';
import { PiggyCard } from './components/PiggyCard';
import { BillsCard } from './components/BillsCard';
import { MarketCard } from './components/MarketCard';
import styles from './Dashboard.module.css';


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
  const { user } = useAuth();
  const { subscriptions } = useFinance();
  // "Pedir plano à IA": abre a janela e busca as 3 ações (API ou plano local com os mesmos números)
  const [aiPlan, setAiPlan] = useState<{ actions: AiPlanAction[]; loading: boolean; blocked?: string } | null>(null);
  // Cofrinhos: os mesmos dados (e contas) da aba Metas
  const { totals: goalTotals, canCreate: canCreateGoal } = useGoals(month);
  // Gráfico de evolução: últimos 3 meses no plano grátis, o ano todo no Premium
  const plan = userPlan(user);
  const chartMonths = CHART_MONTHS[plan];
  // Entradas, saídas, saldo, limites e gráfico vêm das transações (as mesmas da tela de Transações)
  const summary = useMonthFinance(month, chartMonths);
  const { savingsRate, categoryBudgets } = summary;

  const firstName = user?.name ? user.name.split(' ')[0] : 'Visitante';

  // Alerta do topo: categorias que passaram de 80% do teto (warn) ou estouraram (bad) — Slide 1 e 4
  const limitAlerts = buildLimitRows(categoryBudgets).filter((r) => r.status !== 'ok');

  const subsTotal = subscriptions.reduce((acc, s) => acc + (s.price || 0), 0);

  // Insight: a meta mais próxima de terminar com o valor semanal sugerido
  const focusGoal = [...goalTotals.active].sort((a, b) => a.left - b.left)[0];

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

  return (
    <main className={styles.main}>
      <VerifyEmailBanner />
      <motion.section {...fade(0)} className={styles.hello}>
        <div>
          <h1 className={styles.title}>
            {greeting()}, {firstName}
          </h1>
          <p className={styles.subtitle}>Sistema inteligente de análise financeira · {monthName}, num relance.</p>
        </div>
        {/* Alerta de limite (80%+): na mesma linha da saudação, para não roubar uma fileira da grade */}
        {limitAlerts.length > 0 && (
          <div className={styles.alerts} role="alert" aria-live="polite">
            {limitAlerts.slice(0, 2).map((a) => (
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
            {limitAlerts.length > 2 && (
              <button type="button" className={styles.alertMore} onClick={onOpenLimits}>
                +{limitAlerts.length - 2} {limitAlerts.length - 2 === 1 ? 'categoria' : 'categorias'}
              </button>
            )}
          </div>
        )}
        <div className={styles.cta}>
          <Button variant="secondary" size="sm" className={styles.ctaBtn} onClick={onNewTransaction}>
            <LuPlus size={17} /> Nova transação
          </Button>
          <Button variant="primary" size="sm" className={styles.ctaBtn} onClick={askPlan}>
            <LuSparkles size={17} /> Pedir plano à IA
          </Button>
        </div>
      </motion.section>

      {/* Conta nova: confirmar salário, contas e o primeiro gasto (nada é lançado sozinho, #29) */}
      <WelcomeCard month={month} onNewTransaction={onNewTransaction} onOpenBills={onOpenBills} />

      <section className={styles.bento}>
        {/* Saldo + evolução */}
        <BalanceCard summary={summary} plan={plan} />

        {/* Entrou e Saiu: os mesmos cartões da tela de Transações */}
        <IncomeCard summary={summary} className={styles.kpi} motionProps={fade(2)} />
        <ExpenseCard summary={summary} className={styles.kpi} motionProps={fade(3)} />

        {/* Taxa de economia */}
        <SavingsCard savingsRate={savingsRate} palette={palette} dark={dark} />

        {/* Insight da IA */}
        <InsightCard focusGoal={focusGoal} totalIn={summary.totalIn} />

        {/* Limites por categoria */}
        <LimitsCard categoryBudgets={categoryBudgets} palette={palette} dark={dark} onOpenLimits={onOpenLimits} />

        {/* Cofrinhos */}
        <PiggyCard
          goals={goalTotals.active}
          canCreateGoal={canCreateGoal}
          palette={palette}
          dark={dark}
          onOpenGoals={onOpenGoals}
        />

        {/* Contas do mês: os boletos mais urgentes + resumo das assinaturas */}
        <BillsCard onOpenBills={onOpenBills} />

        {/* Mercado hoje + dica */}
        <MarketCard />
      </section>

      {aiPlan && <AiPlanModal actions={aiPlan.actions} loading={aiPlan.loading} blocked={aiPlan.blocked} onClose={() => setAiPlan(null)} />}
    </main>
  );
}
