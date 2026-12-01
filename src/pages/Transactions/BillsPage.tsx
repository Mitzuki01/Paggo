import { useState } from 'react';
import { motion } from 'motion/react';
import { LuCircleAlert, LuClock, LuLightbulb, LuPlus, LuReceipt, LuRepeat } from 'react-icons/lu';
import { useFinance } from '../../context/FinanceContext';
import { useAuth } from '../../context/AuthContext';
import { FREE_SUBSCRIPTIONS, PREMIUM_PRICE, userPlan } from '../../data/plans';
import { useFontStep } from '../../hooks/useFontStep';
import { useToast } from '../../hooks/useToast';
import { useBillPayment } from '../../hooks/useBillPayment';
import { useSubscriptionPrices } from '../../hooks/useSubscriptionPrices';
import type { FixedBillItem, SubscriptionItem } from '../../types/auth';
import type { PaletteId } from '../../types/prefs';
import { brl } from '../../utils/format';
import { monthKeys } from '../../utils/dates';
import { fade } from '../../components/animations/fade';
import { SummaryCard } from '../../components/finance/SummaryCard';
import { Pill } from '../../components/finance/Pill';
import { Modal } from '../../components/ui/Modal';
import { ViewTabs, type TransactionsView } from './components/ViewTabs';
import { UndoToast } from './components/UndoToast';
import { BillRow } from './components/bills/BillRow';
import { BillForm } from './components/bills/BillForm';
import { BillsCalendar } from './components/bills/BillsCalendar';
import { SubscriptionForm } from './components/bills/SubscriptionForm';
import { SubscriptionTile } from './components/bills/SubscriptionTile';
import { GROUPS, billTotals, billView, currentMonthKey, isOpen, newId, priceCheck, type BillView } from './billUtils';
import txStyles from './Transactions.module.css';
import limitStyles from './Limits.module.css';
import styles from './Bills.module.css';

const FADE = 0.3;
const fadeIn = (i: number) => fade(i, FADE);

type Filter = 'todos' | 'abertos' | 'pagos';
const FILTER_LABEL: Record<Filter, string> = { todos: 'Todos', abertos: 'Para pagar', pagos: 'Pagos' };
const FILTER_TEST: Record<Filter, (v: BillView) => boolean> = {
  todos: () => true,
  abertos: (v) => isOpen(v.state),
  pagos: (v) => v.state === 'paid',
};

type Dialog = { kind: 'bill'; id?: string } | { kind: 'sub'; id?: string } | null;
type Toast = { text: string; undo?: () => void };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export interface BillsPageProps {
  /** Mês escolhido no topo ("Novembro 2026"). */
  month: string;
  palette: PaletteId;
  dark: boolean;
  onViewChange: (view: TransactionsView) => void;
}

/**
 * Aba "Boletos e assinaturas" de Transações: as contas fixas do perfil (onboarding) com o status do mês,
 * "Já paguei" (paidMonth, o mesmo botão do Dashboard), calendário de vencimentos e as assinaturas
 * comparadas com o preço oficial (GET /market/subscriptions, a mesma regra da tela de Insights).
 */
export function BillsPage({ month, palette, dark, onViewChange }: BillsPageProps) {
  const { fixedBills, subscriptions, saveFixedBills, saveSubscriptions } = useFinance();
  const setPaid = useBillPayment();
  const prices = useSubscriptionPrices();
  const font = useFontStep();
  const [toast, setToast, closeToast] = useToast<Toast>((t) => (t.undo ? 6000 : 3000));
  const [filter, setFilter] = useState<Filter>('todos');
  const [dialog, setDialog] = useState<Dialog>(null);
  // Plano grátis: até 3 assinaturas (o servidor também barra)
  const { user } = useAuth();
  const subsFull = userPlan(user) === 'free' && subscriptions.length >= FREE_SUBSCRIPTIONS;
  const newSub = () =>
    subsFull
      ? setToast({
          text: `No plano grátis são até ${FREE_SUBSCRIPTIONS} assinaturas. Remova uma ou conheça o Premium (${PREMIUM_PRICE}/mês).`,
        })
      : setDialog({ kind: 'sub' });

  const keys = monthKeys(month);
  const monthKey = keys.current;
  const isCurrent = monthKey === currentMonthKey();
  const isPast = monthKey < currentMonthKey();

  const views = fixedBills.map((b) => billView(b, monthKey)).sort((a, b) => a.day - b.day);
  const totals = billTotals(views);
  const visible = views.filter(FILTER_TEST[isCurrent ? filter : 'todos']);
  const subsTotal = subscriptions.reduce((s, x) => s + x.price, 0);
  const savings = subscriptions
    .map((s) => ({ sub: s, check: priceCheck(s, prices) }))
    .filter((x) => x.check?.kind === 'cheaper');

  /** "Desfazer" do aviso: volta a lista de antes e fecha o aviso. */
  const undoTo = (restore: () => void) => {
    restore();
    setToast(null);
  };

  // ---------- Boletos ----------
  const pay = (id: string) => {
    const bill = fixedBills.find((b) => b.id === id);
    if (!bill) return;
    setPaid(bill, monthKey, true);
    setToast({ text: `Pagamento anotado: ${bill.title}. A despesa entrou em Lançamentos.`, undo: () => undoTo(() => setPaid(bill, monthKey, false)) });
  };

  const saveBill = (data: Pick<FixedBillItem, 'title' | 'value' | 'dueDay' | 'category'>, id?: string) => {
    if (id) {
      saveFixedBills(fixedBills.map((b) => (b.id === id ? { ...b, ...data } : b)));
      setToast({ text: `Boleto salvo: ${data.title}.` });
    } else {
      saveFixedBills([...fixedBills, { id: newId(), status: 'Pendente', ...data }]);
      setToast({ text: `Boleto adicionado: ${data.title}, todo dia ${data.dueDay}.` });
    }
    setDialog(null);
  };

  const removeBill = (id: string) => {
    const before = fixedBills;
    const bill = fixedBills.find((b) => b.id === id);
    saveFixedBills(fixedBills.filter((b) => b.id !== id));
    setToast({ text: `Boleto removido: ${bill?.title ?? ''}.`, undo: () => undoTo(() => saveFixedBills(before)) });
    setDialog(null);
  };

  // ---------- Assinaturas ----------
  const saveSub = (data: Pick<SubscriptionItem, 'name' | 'price' | 'dueDay' | 'service' | 'color'>, id?: string) => {
    if (id) {
      saveSubscriptions(subscriptions.map((s) => (s.id === id ? { ...s, ...data } : s)));
      setToast({ text: `Assinatura salva: ${data.name}.` });
    } else {
      saveSubscriptions([...subscriptions, { id: newId(), ...data }]);
      setToast({ text: `Assinatura adicionada: ${data.name}.` });
    }
    setDialog(null);
  };

  const removeSub = (id: string) => {
    const before = subscriptions;
    const sub = subscriptions.find((s) => s.id === id);
    saveSubscriptions(subscriptions.filter((s) => s.id !== id));
    setToast({ text: `Assinatura removida: ${sub?.name ?? ''}.`, undo: () => undoTo(() => saveSubscriptions(before)) });
    setDialog(null);
  };

  // ---------- Dica do Paggo ----------
  let tip: React.ReactNode;
  if (!fixedBills.length) {
    tip = <>Cadastre as contas que chegam todo mês, como luz, água e aluguel. O Paggo mostra quando cada uma vence e avisa no sino.</>;
  } else if (isPast) {
    tip = (
      <>
        Você está vendo um mês que já passou. Para marcar boletos como pagos, escolha o mês de hoje no seletor lá em cima.
      </>
    );
  } else if (!isCurrent) {
    tip = (
      <>
        Em {keys.name} chegam <b>{brl(totals.total)}</b> em boletos. Separe esse valor assim que o salário cair.
      </>
    );
  } else if (totals.late.length) {
    const first = totals.late[0];
    tip = (
      <>
        <p>
          {totals.late.length === 1 ? (
            <>
              <b>{first.bill.title}</b> venceu há {plural(-first.daysUntil, 'dia', 'dias')}.
            </>
          ) : (
            <>
              <b>{totals.late.length} boletos</b> já venceram.
            </>
          )}{' '}
          Quanto antes pagar, menos juros vêm na próxima conta. Já pagou? Toque em <b>Já paguei</b> e ele sai da lista.
        </p>
        {totals.soonValue > 0 && (
          <p>
            Nos próximos dias ainda saem <b>{brl(totals.soonValue)}</b>. Deixe esse dinheiro separado para não faltar.
          </p>
        )}
      </>
    );
  } else if (totals.left > 0) {
    tip = (
      <>
        Até o fim de {keys.name} ainda saem <b>{brl(totals.left)}</b> em boletos. Deixe esse dinheiro separado para não faltar.
        {savings.length > 0 && (
          <>
            {' '}
            E dá para economizar <b>{brl(savings[0].check?.kind === 'cheaper' ? savings[0].check.saves : 0)} por mês</b> trocando o
            plano de {savings[0].sub.name}.
          </>
        )}
      </>
    );
  } else {
    tip = (
      <>
        Todos os boletos de {keys.name} estão pagos. Muito bem!
        {subsTotal > 0 && (
          <>
            {' '}
            Suas assinaturas somam <b>{brl(subsTotal * 12)} por ano</b>. Vale ver se usa todas.
          </>
        )}
      </>
    );
  }

  const editingBill = dialog?.kind === 'bill' && dialog.id ? fixedBills.find((b) => b.id === dialog.id) : undefined;
  const editingSub = dialog?.kind === 'sub' && dialog.id ? subscriptions.find((s) => s.id === dialog.id) : undefined;

  return (
    <main className={txStyles.page} style={{ fontSize: `${font.fontSizePx}px` }}>
      <motion.section {...fadeIn(0)} className={txStyles.head}>
        <div>
          <h1 className={txStyles.title}>Boletos e assinaturas</h1>
          <p className={txStyles.subtitle}>As contas que chegam todo mês e o que é cobrado direto no cartão.</p>
        </div>
        <div className={txStyles.cta}>
          <button type="button" className={txStyles.btnGhost} onClick={newSub}>
            <LuRepeat size={18} /> Nova assinatura
          </button>
          <button type="button" className={txStyles.btnPrimary} onClick={() => setDialog({ kind: 'bill' })}>
            <LuPlus size={18} /> Novo boleto
          </button>
        </div>
      </motion.section>

      <ViewTabs view="boletos" onChange={onViewChange} />

      {/* ---------- Resumo ---------- */}
      <section className={txStyles.kpis} aria-label={`Resumo dos boletos de ${keys.name}`}>
        {isCurrent ? (
          <SummaryCard
            title={`Ainda falta pagar em ${keys.name}`}
            icon={LuReceipt}
            hero
            value={brl(totals.left)}
            className={txStyles.kpi}
            motionProps={fadeIn(1)}
          >
            <span className={limitStyles.meter} aria-hidden="true">
              <span style={{ width: `${totals.total ? Math.min(100, (totals.paid / totals.total) * 100) : 0}%` }} />
            </span>
            <Pill tone="hero">
              Já pagou {brl(totals.paid)} de {brl(totals.total)}
            </Pill>
          </SummaryCard>
        ) : (
          <SummaryCard title={`Boletos de ${keys.name}`} icon={LuReceipt} hero value={brl(totals.total)} className={txStyles.kpi} motionProps={fadeIn(1)}>
            <Pill tone="hero">{plural(views.length, 'boleto', 'boletos')}</Pill>
          </SummaryCard>
        )}
        <SummaryCard
          title="Venceu e não foi pago"
          icon={LuCircleAlert}
          tone="bad"
          value={plural(totals.late.length, 'boleto', 'boletos')}
          className={txStyles.kpi}
          motionProps={fadeIn(2)}
        >
          {totals.late.length ? (
            <Pill tone="bad">
              {totals.late[0].bill.title} · {brl(totals.late[0].bill.value)}
              {totals.late.length > 1 && ` e mais ${totals.late.length - 1}`}
            </Pill>
          ) : (
            <Pill tone="ok">Nenhum atrasado. Boa!</Pill>
          )}
        </SummaryCard>
        <SummaryCard
          title="Vence nos próximos 7 dias"
          icon={LuClock}
          tone="warn"
          value={plural(totals.soon.length, 'boleto', 'boletos')}
          className={txStyles.kpi}
          motionProps={fadeIn(3)}
        >
          <Pill tone={totals.soon.length ? 'warn' : 'ok'}>
            {totals.soon.length ? `${brl(totals.soonValue)} no total` : 'Nada vencendo agora'}
          </Pill>
        </SummaryCard>
        <SummaryCard title="Assinaturas por mês" icon={LuRepeat} tone="info" value={brl(subsTotal)} className={txStyles.kpi} motionProps={fadeIn(4)}>
          <Pill tone="info">{brl(subsTotal * 12)} por ano</Pill>
        </SummaryCard>
      </section>

      <div className={txStyles.grid}>
        {/* ---------- Lista de boletos ---------- */}
        <motion.section {...fadeIn(5)} className={`${txStyles.card} ${styles.bills}`} aria-labelledby="bills-title">
          <header className={styles.billsHead}>
            <h2 id="bills-title">Seus boletos de {keys.name}</h2>
            {isCurrent && views.length > 0 && (
              <div className={txStyles.seg} role="radiogroup" aria-label="Mostrar">
                {(Object.keys(FILTER_LABEL) as Filter[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    role="radio"
                    aria-checked={filter === f}
                    className={filter === f ? txStyles.segOn : ''}
                    onClick={() => setFilter(f)}
                  >
                    {FILTER_LABEL[f]} <em className={styles.count}>{views.filter(FILTER_TEST[f]).length}</em>
                  </button>
                ))}
              </div>
            )}
          </header>

          {GROUPS.map((g) => {
            const items = visible.filter((v) => g.states.includes(v.state));
            if (!items.length) return null;
            return (
              <div key={g.id}>
                <h3 className={styles.group}>{g.title}</h3>
                <ul className={styles.rows}>
                  {items.map((v) => (
                    <BillRow
                      key={v.bill.id}
                      view={v}
                      monthKey={monthKey}
                      palette={palette}
                      dark={dark}
                      onPay={pay}
                      onEdit={(id) => setDialog({ kind: 'bill', id })}
                    />
                  ))}
                </ul>
              </div>
            );
          })}

          {views.length > 0 && !visible.length && (
            <p className={`${txStyles.muted} ${styles.empty}`}>
              {filter === 'pagos' ? 'Nenhum boleto pago ainda neste mês.' : 'Nada para pagar. Todos os boletos do mês estão pagos!'}
            </p>
          )}

          <button type="button" className={`${limitStyles.addRow} ${styles.addRow}`} onClick={() => setDialog({ kind: 'bill' })}>
            <span className={limitStyles.limitIcon} aria-hidden="true">
              <LuPlus size={19} />
            </span>
            <span>
              {views.length ? 'Adicionar outro boleto' : 'Adicionar o primeiro boleto'}
              <small>Escreva o nome, o valor e o dia em que vence. O Paggo lembra você todo mês.</small>
            </span>
          </button>
        </motion.section>

        {/* ---------- Coluna da direita ---------- */}
        <aside className={txStyles.side}>
          <motion.div {...fadeIn(6)}>
            <BillsCalendar monthKey={monthKey} monthName={keys.name} views={views} subscriptions={subscriptions} />
          </motion.div>
          <motion.section {...fadeIn(7)} className={`${limitStyles.tip} ${styles.tip}`} aria-labelledby="bills-tip-title">
            <h2 id="bills-tip-title">
              <LuLightbulb size={19} aria-hidden="true" /> Dica do Paggo
            </h2>
            <div className={styles.tipBody}>{tip}</div>
          </motion.section>
        </aside>
      </div>

      {/* ---------- Assinaturas ---------- */}
      <motion.section {...fadeIn(8)} className={`${txStyles.card} ${styles.subs}`} aria-labelledby="subs-title">
        <header className={styles.subsHead}>
          <div>
            <h2 id="subs-title">Suas assinaturas</h2>
            <p className={txStyles.muted}>
              {subscriptions.length ? (
                <>
                  Cobradas todo mês no cartão. Juntas dão <b>{brl(subsTotal)} por mês</b>, ou <b>{brl(subsTotal * 12)} por ano</b>.
                </>
              ) : (
                'Streaming, música, academia… tudo que cobra todo mês no cartão.'
              )}
            </p>
          </div>
          <button type="button" className={txStyles.btnGhost} onClick={newSub}>
            <LuPlus size={18} /> Nova assinatura
          </button>
        </header>
        <ul className={styles.subGrid}>
          {subscriptions.map((s) => (
            <SubscriptionTile key={s.id} sub={s} prices={prices} onEdit={(id) => setDialog({ kind: 'sub', id })} />
          ))}
          <li>
            <button type="button" className={styles.subAdd} onClick={newSub}>
              <span aria-hidden="true">
                <LuPlus size={24} />
              </span>
              <b>{subsFull ? 'Mais assinaturas no Premium' : 'Adicionar assinatura'}</b>
              <small>
                {subsFull
                  ? `No plano grátis são até ${FREE_SUBSCRIPTIONS}. No Premium (${PREMIUM_PRICE}/mês), quantas quiser.`
                  : 'Streaming, academia, nuvem, jornal… tudo que cobra todo mês.'}
              </small>
            </button>
          </li>
        </ul>
      </motion.section>

      <div className={txStyles.a11y} role="group" aria-label="Tamanho da letra">
        Tamanho da letra:
        <button type="button" onClick={() => font.changeFont(-1)} disabled={!font.canDecrease} aria-label="Diminuir letra">
          A−
        </button>
        <button type="button" onClick={() => font.changeFont(1)} disabled={!font.canIncrease} aria-label="Aumentar letra">
          A+
        </button>
      </div>

      {/* Celular e tablet: novo boleto pelo botão "+" */}
      <button type="button" className={txStyles.fab} onClick={() => setDialog({ kind: 'bill' })} aria-label="Novo boleto">
        <LuPlus size={28} />
      </button>

      {dialog?.kind === 'bill' && (
        <Modal title={editingBill ? 'Editar boleto' : 'Novo boleto'} onClose={() => setDialog(null)}>
          <BillForm
            bill={editingBill}
            onSave={(data) => saveBill(data, editingBill?.id)}
            onRemove={editingBill ? () => removeBill(editingBill.id) : undefined}
            onCancel={() => setDialog(null)}
          />
        </Modal>
      )}

      {dialog?.kind === 'sub' && (
        <Modal title={editingSub ? 'Editar assinatura' : 'Nova assinatura'} onClose={() => setDialog(null)}>
          <SubscriptionForm
            sub={editingSub}
            prices={prices}
            onSave={(data) => saveSub(data, editingSub?.id)}
            onRemove={editingSub ? () => removeSub(editingSub.id) : undefined}
            onCancel={() => setDialog(null)}
          />
        </Modal>
      )}

      {toast && <UndoToast text={toast.text} onUndo={toast.undo} onClose={closeToast} />}
    </main>
  );
}
