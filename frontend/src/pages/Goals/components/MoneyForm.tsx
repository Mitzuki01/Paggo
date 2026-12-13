import { useId, useState } from 'react';
import { LuCheck } from 'react-icons/lu';
import type { GoalView } from '../../../data/goalSummary';
import { brlInt } from '../../../utils/format';
import { AmountField } from '../../../components/ui/AmountField';
import styles from '../GoalsSimple.module.css';

export type MoveMode = 'deposit' | 'withdraw';

export interface MoneyFormProps {
  goal: GoalView;
  mode: MoveMode;
  /** Saldo do mês que ainda não foi para nenhum cofrinho. */
  freeBalance: number;
  onConfirm: (amount: number) => void;
  onCancel: () => void;
}

/** Valores prontos para tocar: no guardar, 50 / 100 / o valor do mês; no tirar, 50 / 100 / tudo. */
function quickAmounts(goal: GoalView, mode: MoveMode) {
  const list = mode === 'deposit' ? [50, 100, goal.perMonth] : [50, 100, Math.floor(goal.saved)].filter((v) => v <= goal.saved);
  return [...new Set(list.filter((v) => v > 0))].sort((a, b) => a - b).slice(0, 3);
}

/** Guardar ou tirar dinheiro de uma meta: um campo, valores prontos e um botão grande. */
export function MoneyForm({ goal, mode, freeBalance, onConfirm, onCancel }: MoneyFormProps) {
  const uid = useId();
  const deposit = mode === 'deposit';
  const [cents, setCents] = useState(() => (deposit ? Math.min(goal.perMonth || 100, goal.left || 100) * 100 : 0));
  const [tried, setTried] = useState(false);
  const value = cents / 100;

  const error = !tried
    ? ''
    : cents <= 0
      ? 'Digite um valor maior que zero.'
      : !deposit && value > goal.saved
        ? `Esta meta tem ${brlInt(goal.saved)}. Dá para tirar até esse valor.`
        : '';

  const after = Math.max(0, goal.saved + (deposit ? value : -value));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (cents <= 0 || (!deposit && value > goal.saved)) return;
    onConfirm(value);
  };

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <p className={styles.formLead}>
        Hoje a meta <b>{goal.title}</b> tem <b>{brlInt(goal.saved)}</b>.
      </p>

      <AmountField
        id={`${uid}-value`}
        label={deposit ? 'Quanto você quer guardar?' : 'Quanto você quer tirar?'}
        cents={cents}
        onCentsChange={setCents}
        invalid={!!error}
        describedBy={error ? `${uid}-err` : undefined}
        autoFocus
      />
      {error && (
        <p id={`${uid}-err`} className={styles.error} role="alert">
          {error}
        </p>
      )}

      <div className={styles.quick} role="group" aria-label="Valores prontos">
        {quickAmounts(goal, mode).map((v) => (
          <button key={v} type="button" aria-pressed={Math.round(value) === v} onClick={() => setCents(v * 100)}>
            {!deposit && v === Math.floor(goal.saved) ? `Tudo (${brlInt(v)})` : brlInt(v)}
          </button>
        ))}
      </div>

      <p className={styles.formAfter} aria-live="polite">
        Depois disso, a meta fica com <b>{brlInt(after)}</b> de {brlInt(goal.target)}.
      </p>
      {deposit && value > freeBalance && (
        <p className={`${styles.status} ${styles.warn}`}>
          <span aria-hidden="true">!</span> Esse valor é maior do que sobrou no mês ({brlInt(freeBalance)}).
        </p>
      )}

      <div className={styles.formActions}>
        <button type="button" className={styles.btnSoft} onClick={onCancel}>
          Cancelar
        </button>
        <button type="submit" className={styles.btnMain}>
          <LuCheck size={22} aria-hidden="true" /> {deposit ? `Guardar ${brlInt(value)}` : `Tirar ${brlInt(value)}`}
        </button>
      </div>
    </form>
  );
}
