import { useState } from 'react';
import { motion } from 'motion/react';
import { LuLock, LuPlus } from 'react-icons/lu';
import { useMonthFinance } from '../../context/FinanceContext';
import { useGoals } from '../../hooks/useGoals';
import { useFontStep } from '../../hooks/useFontStep';
import { useToast } from '../../hooks/useToast';
import { PREMIUM_PRICE } from '../../data/plans';
import type { NewGoalInput } from '../../data/goalSummary';
import { brlInt } from '../../utils/format';
import { fade } from '../../components/animations/fade';
import { Modal } from '../../components/ui/Modal';
import { UndoToast } from '../Transactions/components/UndoToast';
import { GoalItem } from './components/GoalItem';
import { MoneyForm, type MoveMode } from './components/MoneyForm';
import { DoneGoalRow } from './components/DoneGoalRow';
import { NewGoalForm } from './components/NewGoalForm';
import { GoalDeleteConfirm } from './components/GoalDeleteConfirm';
import goalStyles from './Goals.module.css';
import styles from './GoalsSimple.module.css';

const fadeIn = (i: number) => fade(i, 0.3);

/** Janelas: guardar/tirar dinheiro, criar meta, excluir meta ou aviso do Premium. */
type Dialog =
  | { mode: 'move'; id: number; move: MoveMode }
  | { mode: 'new' }
  | { mode: 'delete'; id: number }
  | { mode: 'premium' }
  | null;

export interface GoalsPageProps {
  /** Mês escolhido no topo ("Novembro 2026"). */
  month: string;
}

/**
 * Aba "Metas", versão simples (pensada para quem tem pouca familiaridade com apps):
 * um resumo em frases, um cartão grande por meta com dois botões (guardar / tirar)
 * e as metas já conquistadas no fim. Os dados vêm do hook useGoals, o mesmo do Dashboard.
 */
export function GoalsPage({ month }: GoalsPageProps) {
  const goals = useGoals(month);
  const { keys, totals, plan, canCreate, freeLimit } = goals;
  const { balance } = useMonthFinance(month);
  const font = useFontStep();
  const [toast, setToast, closeToast] = useToast<string>(() => 3500);
  const [dialog, setDialog] = useState<Dialog>(null);

  const { active, done } = totals;
  const viewOf = (id: number) => goals.views.find((g) => g.id === id);
  const monthInGoals = goals.views.reduce((s, g) => s + g.inMonth, 0);
  const freeBalance = Math.max(0, balance - monthInGoals);
  const percent = Math.min(100, Math.round(totals.progress * 100));
  const behind = totals.behind[0];
  const missing = Math.max(0, totals.planned - totals.inMonth);

  // ---------- Ações ----------
  const openMove = (id: number, move: MoveMode) => setDialog({ mode: 'move', id, move });

  const confirmMove = (id: number, move: MoveMode, amount: number) => {
    const g = viewOf(id);
    if (!g) return;
    if (move === 'deposit') {
      goals.deposit(id, amount);
      setToast(g.saved + amount >= g.target ? `Meta ${g.title} completa! Parabéns!` : `Pronto! ${brlInt(amount)} guardados em ${g.title}.`);
    } else {
      goals.withdraw(id, amount);
      setToast(`Pronto! ${brlInt(amount)} tirados de ${g.title}.`);
    }
    setDialog(null);
  };

  const newGoal = () => setDialog(canCreate ? { mode: 'new' } : { mode: 'premium' });

  const createGoal = (input: NewGoalInput) => {
    const id = goals.create(input);
    if (id === null) {
      setDialog({ mode: 'premium' });
      return;
    }
    setDialog(null);
    setToast(`Meta ${input.title} criada. Agora é só guardar um pouco por mês!`);
  };

  const deleteGoal = (id: number) => {
    const g = viewOf(id);
    goals.remove(id);
    setDialog(null);
    if (g) setToast(`Meta ${g.title} excluída.`);
  };

  const moving = dialog?.mode === 'move' ? viewOf(dialog.id) : undefined;

  return (
    <main className={styles.page} style={{ fontSize: `${font.fontSizePx}px` }}>
      <motion.section {...fadeIn(0)} className={styles.head}>
        <div>
          <h1 className={styles.title}>Suas metas</h1>
          <p className={styles.subtitle}>Guarde um pouco por mês para realizar seus sonhos.</p>
        </div>
        <button type="button" className={styles.btnMain} onClick={newGoal}>
          {canCreate ? <LuPlus size={22} aria-hidden="true" /> : <LuLock size={20} aria-hidden="true" />} Criar nova meta
        </button>
      </motion.section>

      {/* ---------- Resumo em frases ---------- */}
      {active.length > 0 && (
        <motion.section {...fadeIn(1)} className={styles.summary} aria-label="Resumo das metas">
          <p className={styles.summaryBig}>
            Você já guardou <strong>{brlInt(totals.saved)}</strong>
          </p>
          <p className={styles.summarySmall}>
            de {brlInt(totals.target)} somando {active.length === 1 ? 'sua meta' : `suas ${active.length} metas`}
          </p>
          <div className={styles.summaryBar} aria-hidden="true">
            <span style={{ width: `${percent}%` }} />
          </div>
          <p className={styles.summaryTip}>
            {behind
              ? `Atenção: em ${behind.missedMonth ?? 'um mês'} não entrou dinheiro na meta ${behind.title}.`
              : totals.planned > 0 && missing > 0
                ? `Em ${keys.name}, ainda faltam ${brlInt(missing)} para guardar o combinado do mês.`
                : totals.planned > 0
                  ? `Muito bem! O combinado de ${keys.name} já está guardado.`
                  : 'Guarde quanto puder, quando puder.'}
          </p>
        </motion.section>
      )}

      {/* ---------- Metas em andamento ---------- */}
      <section aria-labelledby="goals-title">
        <h2 id="goals-title" className={styles.sectionTitle}>
          Metas em andamento
        </h2>
        {active.length ? (
          <div className={styles.list}>
            {active.map((g, i) => (
              <motion.div key={g.id} {...fadeIn(2 + i)}>
                <GoalItem
                  goal={g}
                  onDeposit={(id) => openMove(id, 'deposit')}
                  onWithdraw={(id) => openMove(id, 'withdraw')}
                  onDelete={(id) => setDialog({ mode: 'delete', id })}
                />
              </motion.div>
            ))}
          </div>
        ) : (
          <div className={styles.empty}>
            <p>Você ainda não tem nenhuma meta.</p>
            <p>Que tal começar? Pode ser uma viagem, uma reserva para emergências ou a casa própria.</p>
            <button type="button" className={styles.btnMain} onClick={newGoal}>
              <LuPlus size={22} aria-hidden="true" /> Criar minha primeira meta
            </button>
          </div>
        )}
        {!canCreate && plan !== 'premium' && (
          <p className={styles.note}>
            No plano grátis cabem {freeLimit} metas ao mesmo tempo.{' '}
            <button type="button" className={styles.link} onClick={() => setDialog({ mode: 'premium' })}>
              Ver o Premium
            </button>
          </p>
        )}
      </section>

      {/* ---------- Conquistadas ---------- */}
      {done.length > 0 && (
        <section aria-labelledby="done-title">
          <h2 id="done-title" className={styles.sectionTitle}>
            Metas que você já conquistou
          </h2>
          <ul className={`${goalStyles.doneList} ${styles.doneList}`}>
            {done.map((g) => (
              <DoneGoalRow key={g.id} goal={g} />
            ))}
          </ul>
        </section>
      )}

      <div className={styles.a11y} role="group" aria-label="Tamanho da letra">
        Tamanho da letra:
        <button type="button" onClick={() => font.changeFont(-1)} disabled={!font.canDecrease} aria-label="Diminuir letra">
          A−
        </button>
        <button type="button" onClick={() => font.changeFont(1)} disabled={!font.canIncrease} aria-label="Aumentar letra">
          A+
        </button>
      </div>

      {dialog?.mode === 'move' && moving && (
        <Modal title={dialog.move === 'deposit' ? 'Guardar dinheiro' : 'Tirar dinheiro'} onClose={() => setDialog(null)}>
          <MoneyForm
            key={`${moving.id}-${dialog.move}`}
            goal={moving}
            mode={dialog.move}
            freeBalance={freeBalance}
            onConfirm={(amount) => confirmMove(moving.id, dialog.move, amount)}
            onCancel={() => setDialog(null)}
          />
        </Modal>
      )}

      {dialog?.mode === 'new' && (
        <Modal title="Nova meta" onClose={() => setDialog(null)}>
          <NewGoalForm onSave={createGoal} onCancel={() => setDialog(null)} />
        </Modal>
      )}

      {dialog?.mode === 'delete' &&
        (() => {
          const g = viewOf(dialog.id);
          return g ? <GoalDeleteConfirm goal={g} onConfirm={() => deleteGoal(g.id)} onCancel={() => setDialog(null)} /> : null;
        })()}

      {dialog?.mode === 'premium' && (
        <Modal title="Mais metas no Premium" size="sm" onClose={() => setDialog(null)}>
          <div className={styles.form}>
            <p className={styles.formLead}>
              No plano grátis cabem <b>{freeLimit} metas</b> ao mesmo tempo. Com o Premium ({PREMIUM_PRICE}/mês) você cria quantas
              quiser.
            </p>
            <p className={styles.formLead}>O pagamento do Premium ainda não está disponível neste protótipo.</p>
            <div className={styles.formActions}>
              <button type="button" className={styles.btnMain} onClick={() => setDialog(null)} data-autofocus>
                Entendi
              </button>
            </div>
          </div>
        </Modal>
      )}

      {toast && <UndoToast text={toast} onClose={closeToast} />}
    </main>
  );
}
