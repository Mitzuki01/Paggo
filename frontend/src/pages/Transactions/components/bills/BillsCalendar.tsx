import { LuBell } from 'react-icons/lu';
import type { SubscriptionItem } from '../../../../types/auth';
import { WEEKDAY_INITIALS } from '../../../../utils/dates';
import { REMIND_DAYS, currentMonthKey, daysInMonth, type BillView } from '../../../../utils/billUtils';
import txStyles from '../../Transactions.module.css';
import styles from '../../Bills.module.css';

export interface BillsCalendarProps {
  monthKey: string;
  monthName: string;
  views: BillView[];
  subscriptions: SubscriptionItem[];
}

type Mark = 'late' | 'open' | 'paid' | 'sub';
const MARK_LABEL: Record<Mark, string> = { late: 'vencido', open: 'para pagar', paid: 'pago', sub: 'assinatura' };

/** Calendário do mês com uma bolinha em cada dia que tem boleto ou assinatura. */
export function BillsCalendar({ monthKey, monthName, views, subscriptions }: BillsCalendarProps) {
  const [y, m] = monthKey.split('-').map(Number);
  const total = daysInMonth(monthKey);
  const firstWeekday = new Date(y, m - 1, 1).getDay();
  const isCurrent = monthKey === currentMonthKey();
  const today = new Date().getDate();

  const marks = new Map<number, { marks: Set<Mark>; names: string[] }>();
  const add = (day: number, mark: Mark, name: string) => {
    const d = Math.min(day, total);
    const entry = marks.get(d) ?? { marks: new Set<Mark>(), names: [] };
    entry.marks.add(mark);
    entry.names.push(name);
    marks.set(d, entry);
  };
  for (const v of views) add(v.day, v.state === 'late' ? 'late' : v.state === 'paid' ? 'paid' : 'open', v.bill.title);
  for (const s of subscriptions) add(s.dueDay, 'sub', s.name);

  const cells: (number | null)[] = [...Array(firstWeekday).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)];

  return (
    <section className={`${txStyles.card} ${styles.calendar}`} aria-labelledby="bills-cal-title">
      <header className={txStyles.cardHead}>
        <h2 id="bills-cal-title">Calendário de {monthName}</h2>
        {isCurrent && <span className={txStyles.badge}>Hoje é dia {today}</span>}
      </header>

      {/* Leitores de tela recebem a lista de vencimentos; a grade é só visual */}
      <ul className={txStyles.srOnly}>
        {[...marks.entries()]
          .sort((a, b) => a[0] - b[0])
          .map(([d, e]) => (
            <li key={d}>
              Dia {d}: {e.names.join(', ')} ({[...e.marks].map((k) => MARK_LABEL[k]).join(', ')})
            </li>
          ))}
      </ul>
      <div className={styles.days} aria-hidden="true">
        {WEEKDAY_INITIALS.map((w, i) => (
          <span key={i} className={styles.weekday}>
            {w}
          </span>
        ))}
        {cells.map((d, i) => {
          if (d === null) return <span key={`e${i}`} />;
          const entry = marks.get(d);
          const isToday = isCurrent && d === today;
          const past = isCurrent ? d < today : monthKey < currentMonthKey();
          const cls = [
            styles.day,
            past ? styles.dayPast : '',
            isToday ? styles.dayToday : '',
            entry?.marks.has('late') ? styles.dayLate : entry?.marks.has('open') && !isToday ? styles.dayOpen : '',
          ].join(' ');
          return (
            <span key={d} className={cls} title={entry?.names.join(', ')}>
              {d}
              <span className={styles.dots} aria-hidden="true">
                {[...(entry?.marks ?? [])].map((k) => (
                  <i key={k} className={styles[`dot_${k}`]} />
                ))}
              </span>
            </span>
          );
        })}
      </div>

      <ul className={styles.calLegend} aria-label="O que cada cor quer dizer">
        <li>
          <i className={styles.dot_late} /> Vencido
        </li>
        <li>
          <i className={styles.dot_open} /> Para pagar
        </li>
        <li>
          <i className={styles.dot_paid} /> Pago
        </li>
        <li>
          <i className={styles.dot_sub} /> Assinatura
        </li>
      </ul>

      <p className={styles.bellNote}>
        <span aria-hidden="true">
          <LuBell size={20} />
        </span>
        O sino lá em cima avisa quando um boleto vence em até {REMIND_DAYS} dias ou já venceu.
      </p>
    </section>
  );
}
