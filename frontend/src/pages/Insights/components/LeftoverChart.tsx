import type { MonthPoint } from '../../../data/financeSummary';
import { brlInt } from '../../../utils/format';
import styles from '../Insights.module.css';

/** Barras simples de "quanto sobrou" em cada mês, dentro do cartão roxo do resumo. */
export function LeftoverChart({ series }: { series: MonthPoint[] }) {
  const max = Math.max(1, ...series.map((m) => Math.max(0, m.saldo)));
  const last = series.length - 1;
  return (
    <figure className={styles.chartBox} aria-label="Quanto sobrou em cada mês">
      <figcaption className={styles.chartTitle}>Quanto sobrou em cada mês</figcaption>
      <div className={styles.chart}>
        {series.map((m, i) => {
          const negative = m.saldo < 0;
          // Mês que faltou dinheiro: barra mínima e valor com sinal de menos
          // 82% no máximo: o valor escrito em cima da barra precisa de espaço dentro da coluna
          const height = negative ? 3 : Math.max(3, (m.saldo / max) * 82);
          return (
            <div key={m.key} className={`${styles.chartCol} ${i === last ? styles.chartNow : ''}`}>
              <div className={styles.chartTrack}>
                <em>{negative ? `−${brlInt(-m.saldo)}` : brlInt(m.saldo)}</em>
                <i style={{ height: `${height}%` }} className={negative ? styles.chartNeg : ''} />
              </div>
              <small>{m.label}</small>
            </div>
          );
        })}
      </div>
    </figure>
  );
}
