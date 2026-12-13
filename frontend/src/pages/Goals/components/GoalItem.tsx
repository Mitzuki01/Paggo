import { LuMinus, LuPlus } from 'react-icons/lu';
import type { GoalView } from '../../../data/goalSummary';
import { brlInt } from '../../../utils/format';
import { MONTHS_LOWER, parseIsoMonth } from '../../../utils/dates';
import styles from '../GoalsSimple.module.css';

export interface GoalItemProps {
  goal: GoalView;
  onDeposit: (id: number) => void;
  onWithdraw: (id: number) => void;
  onDelete: (id: number) => void;
}

/** "julho de 2027" */
function longMonth(key: string) {
  const { y, m } = parseIsoMonth(key);
  return `${MONTHS_LOWER[m]} de ${y}`;
}

/** Uma frase só, em linguagem simples, dizendo o que fazer com a meta. */
function nextStep(g: GoalView) {
  if (g.left <= 0) return 'Você chegou lá! Parabéns.';
  if (g.perMonth <= 0) return 'Sem data para terminar. Guarde quanto puder, quando puder.';
  const until = g.deadline ? ` até ${longMonth(g.deadline)}` : '';
  return `Guarde ${brlInt(g.perMonth)} por mês${until}.`;
}

/** Situação da meta em palavras, com símbolo (não depende só da cor). */
function statusOf(g: GoalView): { text: string; symbol: string; tone: 'ok' | 'warn' | 'info' } {
  if (g.status === 'behind') return { text: `Em ${g.missedMonth ?? 'um mês'} não guardou nada`, symbol: '!', tone: 'warn' };
  if (g.status === 'onTrack') return { text: 'Está em dia', symbol: '✓', tone: 'ok' };
  if (g.status === 'starting') return { text: 'Ainda sem dinheiro guardado', symbol: '•', tone: 'info' };
  return { text: 'Sem data para terminar', symbol: '•', tone: 'info' };
}

/**
 * Cartão simples de uma meta: nome, quanto já tem, barra grossa com %, uma frase do que fazer
 * e dois botões grandes (guardar / tirar). Excluir fica discreto, embaixo.
 */
export function GoalItem({ goal: g, onDeposit, onWithdraw, onDelete }: GoalItemProps) {
  const Icon = g.type.icon;
  const percent = Math.min(100, Math.round(g.progress * 100));
  const status = statusOf(g);

  return (
    <article className={styles.goal} style={{ '--goal-color': g.color } as React.CSSProperties} aria-labelledby={`goal-${g.id}`}>
      <header className={styles.goalHead}>
        <span className={styles.goalIcon} aria-hidden="true">
          <Icon size={26} />
        </span>
        <h3 id={`goal-${g.id}`} className={styles.goalName}>
          {g.title}
        </h3>
      </header>

      <p className={styles.amount}>
        <strong>{brlInt(g.saved)}</strong> <span>de {brlInt(g.target)}</span>
      </p>

      <div className={styles.bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={`${percent}% da meta ${g.title}`}>
        <span style={{ width: `${percent}%` }} />
      </div>
      <p className={styles.barText}>
        <b>{percent}%</b> {g.left > 0 ? `· faltam ${brlInt(g.left)}` : '· meta completa'}
      </p>

      <p className={styles.step}>{nextStep(g)}</p>
      <p className={`${styles.status} ${styles[status.tone]}`}>
        <span aria-hidden="true">{status.symbol}</span> {status.text}
      </p>

      <div className={styles.actions}>
        <button type="button" className={styles.btnMain} onClick={() => onDeposit(g.id)}>
          <LuPlus size={22} aria-hidden="true" /> Guardar dinheiro
        </button>
        <button type="button" className={styles.btnSoft} onClick={() => onWithdraw(g.id)} disabled={g.saved <= 0}>
          <LuMinus size={20} aria-hidden="true" /> Tirar dinheiro
        </button>
      </div>
      <button type="button" className={styles.linkDanger} onClick={() => onDelete(g.id)}>
        Excluir esta meta
      </button>
    </article>
  );
}
