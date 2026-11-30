import { brl } from '../../../utils/format';
import styles from '../Insights.module.css';

interface Props {
  prevName: string;
  monthName: string;
  /** Mesmo trecho do mês anterior quando o mês ainda está em andamento (ver summarizeMonth). */
  prevIn: number;
  prevOut: number;
  totalIn: number;
  totalOut: number;
  hint: string;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Tabela "Comparado com outubro": entrou, saiu e sobrou lado a lado, com uma frase no fim. */
export function MonthCompare({ prevName, monthName, prevIn, prevOut, totalIn, totalOut, hint }: Props) {
  const rows = [
    { label: 'Entrou', prev: prevIn, now: totalIn, goodWhenUp: true },
    { label: 'Saiu', prev: prevOut, now: totalOut, goodWhenUp: false },
    { label: 'Sobrou', prev: prevIn - prevOut, now: totalIn - totalOut, goodWhenUp: true },
  ];
  const outDiff = totalOut - prevOut;

  return (
    <section className={`${styles.card} ${styles.panel}`} aria-labelledby="ins-compare">
      <h2 id="ins-compare" className={styles.panelTitle} title={hint}>
        Comparado com {prevName}
      </h2>
      <div className={styles.tableScroll}>
        <table className={styles.compare}>
        <thead>
          <tr>
            <th aria-label="O quê" />
            <th>{cap(prevName)}</th>
            <th>{cap(monthName)}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const up = r.now > r.prev;
            const same = Math.abs(r.now - r.prev) < 0.005;
            const good = up === r.goodWhenUp;
            return (
              <tr key={r.label}>
                <td>{r.label}</td>
                <td>{brl(r.prev)}</td>
                <td className={same ? '' : good ? styles.okText : styles.warnText}>
                  {brl(r.now)}
                  {!same && <span aria-label={up ? 'subiu' : 'caiu'}> {up ? '↑' : '↓'}</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
        </table>
      </div>
      <p className={`${styles.compareNote} ${outDiff <= 0 ? styles.okText : styles.warnText}`}>
        {Math.abs(outDiff) < 0.005
          ? `Você gastou o mesmo que em ${prevName}.`
          : outDiff < 0
            ? `Você gastou ${brl(-outDiff)} a menos que em ${prevName}.`
            : `Você gastou ${brl(outDiff)} a mais que em ${prevName}.`}
      </p>
    </section>
  );
}
