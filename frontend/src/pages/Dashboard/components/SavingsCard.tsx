import { motion } from 'motion/react';
import { LuTarget } from 'react-icons/lu';
import { SAVINGS_TARGET } from '../../../data/financeSummary';
import { pct } from '../../../utils/format';
import { seriesColor } from '../../../utils/palette';
import type { PaletteId } from '../../../types/prefs';
import { fade } from '../../../components/animations/fade';
import styles from '../Dashboard.module.css';

/** Anel da taxa de economia do mês, comparada com a meta (SAVINGS_TARGET). As cores seguem a paleta. */
export function SavingsCard({ savingsRate, palette, dark }: { savingsRate: number; palette: PaletteId; dark: boolean }) {
  const [ringStart, ringEnd] =
    palette === 'padrao' ? ['#7c3aed', '#e879f9'] : [seriesColor(palette, dark, 0, ''), seriesColor(palette, dark, 0, '')];
  return (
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
  );
}
