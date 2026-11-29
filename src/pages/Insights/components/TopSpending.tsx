import { EXPENSE_CATEGORIES } from '../../../data/transactionCategories';
import { brl } from '../../../utils/format';
import styles from '../Insights.module.css';

/** "Onde você mais gastou": as 4 categorias com mais despesas no mês, com barra proporcional. */
export function TopSpending({ byCategory }: { byCategory: Map<string, number> }) {
  const top = [...byCategory.entries()]
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  const max = top[0]?.[1] ?? 1;

  return (
    <section className={`${styles.card} ${styles.panel}`} aria-labelledby="ins-top">
      <h2 id="ins-top" className={styles.panelTitle}>
        Onde você mais gastou
      </h2>
      {top.length === 0 ? (
        <p className={styles.muted}>Nenhum gasto anotado neste mês.</p>
      ) : (
        <ul className={styles.topList}>
          {top.map(([id, value]) => {
            const cat = EXPENSE_CATEGORIES.find((c) => c.id === id);
            return (
              <li key={id}>
                <div className={styles.topRow}>
                  <span>{cat?.label ?? 'Outros'}</span>
                  <b>{brl(value)}</b>
                </div>
                <div className={styles.meter} aria-hidden="true">
                  <span style={{ width: `${(value / max) * 100}%`, background: cat?.color ?? '#7c3aed' }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
