import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { TopNav, type PageId } from '../TopNav/TopNav';
import type { TransactionsView } from '../../../pages/Transactions/components/ViewTabs';
import { usePrefs } from '../../../hooks/usePrefs';
import { useThemePreference } from '../../../hooks/useThemePreference';
import { useStoredPage } from '../../../hooks/useStoredPage';
import { useFinance, useMonthFinance } from '../../../context/FinanceContext';
import { useGoals } from '../../../hooks/useGoals';
import { AssistantChat } from '../../ai/AssistantChat';
import { buildAiUiContext } from '../../../services/aiService';
import { FONT_STEPS } from '../../../constants/palettes';
import { monthLabel } from '../../../utils/dates';
import { useTransactions } from '../../../context/TransactionsContext';
import { useAuth } from '../../../context/AuthContext';
import styles from './HomeLayout.module.css';

// Cada tela interna vem num arquivo próprio: os gráficos (Recharts) só baixam com o Início (#37)
const loadDashboard = () => import('../../../pages/Dashboard/Dashboard');
const loadTransactions = () => import('../../../pages/Transactions/TransactionsPage');
const loadLimits = () => import('../../../pages/Transactions/LimitsPage');
const loadBills = () => import('../../../pages/Transactions/BillsPage');
const loadGoals = () => import('../../../pages/Goals/GoalsPage');
const loadInsights = () => import('../../../pages/Insights/InsightsPage');
const loadSettings = () => import('../../../pages/Settings/SettingsPage');
const Dashboard = lazy(() => loadDashboard().then((m) => ({ default: m.Dashboard })));
const TransactionsPage = lazy(() => loadTransactions().then((m) => ({ default: m.TransactionsPage })));
const LimitsPage = lazy(() => loadLimits().then((m) => ({ default: m.LimitsPage })));
const BillsPage = lazy(() => loadBills().then((m) => ({ default: m.BillsPage })));
const GoalsPage = lazy(() => loadGoals().then((m) => ({ default: m.GoalsPage })));
const InsightsPage = lazy(() => loadInsights().then((m) => ({ default: m.InsightsPage })));
const SettingsPage = lazy(() => loadSettings().then((m) => ({ default: m.SettingsPage })));

/** Todas as abas do menu têm tela. */
const READY_PAGES = ['Dashboard', 'Transações', 'Metas', 'Insights', 'Configurações'] as const satisfies readonly PageId[];
const TX_VIEWS = ['lancamentos', 'limites', 'boletos'] as const satisfies readonly TransactionsView[];

/**
 * Casca do app logado: menu do topo + a aba escolhida.
 * Tema e aba salvos ficam nos hooks useThemePreference e useStoredPage.
 */
export function HomeLayout() {
  const [dark, toggleTheme] = useThemePreference();
  // Acessibilidade (Slide 7): paleta, letra legível e tamanho da fonte reagem ao menu do topo
  const { prefs } = usePrefs();
  const palette = prefs.palette ?? 'padrao';
  const fontScale = FONT_STEPS[Math.min(FONT_STEPS.length - 1, Math.max(0, prefs.fontStep))];
  const [month, setMonth] = useState(() => monthLabel());

  // Com o painel aberto, baixa as outras telas em segundo plano: trocar de aba continua instantâneo
  useEffect(() => {
    const id = window.setTimeout(() => {
      for (const load of [loadDashboard, loadTransactions, loadLimits, loadBills, loadGoals, loadInsights, loadSettings]) {
        load().catch(() => {
          /* sem internet agora: a tela é baixada quando a pessoa abrir */
        });
      }
    }, 2500);
    return () => window.clearTimeout(id);
  }, []);
  const [page, navigate] = useStoredPage(READY_PAGES, 'Dashboard');
  // Dentro de Transações: "Lançamentos" ou "Limites do mês" (também fica salvo para o F5)
  const [txView, changeTxView] = useStoredPage(TX_VIEWS, 'lancamentos', 'transactionsView');

  // Falha de sync: aviso visível + retry automático quando a rede volta.
  // Vale para transações e para o perfil (limites, boletos, cofrinhos).
  const { syncPending: txSyncPending, retrySync: retryTxSync } = useTransactions();
  const { profileSyncPending, retryProfileSync } = useAuth();
  const syncPending = txSyncPending || profileSyncPending;
  const retrySync = useCallback(() => {
    if (txSyncPending) retryTxSync();
    if (profileSyncPending) retryProfileSync();
  }, [txSyncPending, retryTxSync, profileSyncPending, retryProfileSync]);
  useEffect(() => {
    if (!syncPending) return;
    const online = () => retrySync();
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  }, [syncPending, retrySync]);

  // Assistente: respostas locais usam os mesmos números dos cards (mesmo sem API)
  const { subscriptions, categoryBudgets } = useFinance();
  const { totals: goalTotals, deposit: goalDeposit } = useGoals(month);
  const summary = useMonthFinance(month);
  const focusGoal = [...goalTotals.active].sort((a, b) => a.left - b.left)[0];
  const chatUi = buildAiUiContext({
    income: summary.totalIn,
    expense: summary.totalOut,
    budgets: categoryBudgets,
    subscriptionsTotal: subscriptions.reduce((acc, s) => acc + (s.price || 0), 0),
    goal: focusGoal ? { id: focusGoal.id, title: focusGoal.title, left: focusGoal.left, progress: focusGoal.progress, perMonth: focusGoal.perMonth } : null,
  });

  const openTransactions = (view: TransactionsView) => {
    changeTxView(view);
    navigate('Transações');
  };

  return (
    <div
      className={`${styles.shell} ${dark ? styles.dark : ''} ${palette !== 'padrao' ? styles[`pal_${palette}`] : ''} ${
        prefs.readable ? styles.readable : ''
      } ${page !== 'Dashboard' ? styles.scrollable : ''}`}
      style={{ fontSize: `${Math.round(16 * fontScale)}px` }}
    >
      <div className={styles.inner}>
        {syncPending && (
          <div className={styles.syncBanner} role="alert">
            <span>Não consegui salvar suas últimas mudanças no servidor.</span>
            <button type="button" onClick={retrySync}>Tentar de novo</button>
          </div>
        )}
        <TopNav
          dark={dark}
          onToggleTheme={toggleTheme}
          month={month}
          onMonthChange={setMonth}
          active={page}
          onNavigate={navigate}
        />
        <Suspense
          fallback={
            <div className={styles.pageLoading} role="status">
              <span className="sr-only">Carregando...</span>
            </div>
          }
        >
          {page === 'Configurações' ? (
            <SettingsPage dark={dark} onToggleTheme={toggleTheme} />
          ) : page === 'Metas' ? (
            <GoalsPage month={month} />
          ) : page === 'Insights' ? (
            <InsightsPage month={month} />
          ) : page === 'Transações' ? (
            txView === 'limites' ? (
              <LimitsPage month={month} palette={palette} dark={dark} onViewChange={changeTxView} />
            ) : txView === 'boletos' ? (
              <BillsPage month={month} palette={palette} dark={dark} onViewChange={changeTxView} />
            ) : (
              <TransactionsPage month={month} palette={palette} dark={dark} onViewChange={changeTxView} />
            )
          ) : (
            <Dashboard
              month={month}
              palette={palette}
              dark={dark}
              onNewTransaction={() => openTransactions('lancamentos')}
              onOpenLimits={() => openTransactions('limites')}
              onOpenBills={() => openTransactions('boletos')}
              onOpenGoals={() => navigate('Metas')}
            />
          )}
        </Suspense>
      </div>
      <AssistantChat
        ui={chatUi}
        onDepositGoal={(id) => goalDeposit(id, 50)}
        onOpenTransactions={() => openTransactions('lancamentos')}
      />
    </div>
  );
}
