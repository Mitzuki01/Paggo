import { motion } from 'motion/react';
import { GoArrowRight } from 'react-icons/go';
import { useMonthFinance } from '../../../context/FinanceContext';
import { brl, pct } from '../../../utils/format';
import { seriesColor } from '../../../utils/palette';
import type { PaletteId } from '../../../types/prefs';
import { fade } from '../../../components/animations/fade';
import { categoryIcon } from '../dashboardUtils';
import styles from '../Dashboard.module.css';

/** As 5 categorias mais perto do limite, com a barra de quanto já foi usado. */
export function LimitsCard({
  categoryBudgets,
  palette,
  dark,
  onOpenLimits,
}: {
  categoryBudgets: ReturnType<typeof useMonthFinance>['categoryBudgets'];
  palette: PaletteId;
  dark: boolean;
  onOpenLimits?: () => void;
}) {
  const topCategories = [...categoryBudgets]
    .filter((c) => c.limit > 0)
    .sort((a, b) => b.spent / b.limit - a.spent / a.limit)
    .slice(0, 5);
  return (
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
  );
}
