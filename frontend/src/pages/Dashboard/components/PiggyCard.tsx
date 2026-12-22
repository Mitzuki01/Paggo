import { motion } from 'motion/react';
import { LuPlus } from 'react-icons/lu';
import type { useGoals } from '../../../hooks/useGoals';
import { brl, pct } from '../../../utils/format';
import { seriesColor } from '../../../utils/palette';
import type { PaletteId } from '../../../types/prefs';
import { fade } from '../../../components/animations/fade';
import { GOAL_COLORS } from '../dashboardUtils';
import styles from '../Dashboard.module.css';

type Goal = ReturnType<typeof useGoals>['totals']['active'][number];

/** Até 3 cofrinhos em andamento (os mesmos dados da aba Metas) e o atalho para criar outro. */
export function PiggyCard({
  goals,
  canCreateGoal,
  palette,
  dark,
  onOpenGoals,
}: {
  /** Cofrinhos em andamento (useGoals().totals.active). */
  goals: Goal[];
  canCreateGoal: boolean;
  palette: PaletteId;
  dark: boolean;
  onOpenGoals?: () => void;
}) {
  return (
    <motion.article {...fade(7)} className={`${styles.card} ${styles.listCard}`}>
      <header className={styles.cardHead}>
        <h3>Cofrinhos</h3>
        <button type="button" className={styles.link} onClick={onOpenGoals}>
          <LuPlus size={14} /> Nova meta
        </button>
      </header>
      {goals.slice(0, 3).map((g, i) => {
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
      {goals.length < 4 && (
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
  );
}
