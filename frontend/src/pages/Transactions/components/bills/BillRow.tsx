import { createElement } from 'react';
import { LuCheck, LuCircleAlert, LuClock, LuPencil } from 'react-icons/lu';
import { categoryById } from '../../../../data/transactionCategories';
import type { PaletteId } from '../../../../types/prefs';
import { brl } from '../../../../utils/format';
import { catColor } from '../../transactionUtils';
import { billIcon, isOpen, stateLabel, type BillView } from '../../../../utils/billUtils';
import styles from '../../Bills.module.css';

export interface BillRowProps {
  view: BillView;
  /** "aaaa-mm" do mês na tela, para escrever "24/11". */
  monthKey: string;
  palette: PaletteId;
  dark: boolean;
  onPay: (id: string) => void;
  onEdit: (id: string) => void;
}

const ROW_CLASS: Partial<Record<BillView['state'], string>> = { late: styles.rowLate, today: styles.rowToday, paid: styles.rowPaid };
const PILL_CLASS: Record<BillView['state'], string> = {
  late: styles.stLate,
  today: styles.stToday,
  soon: styles.stSoon,
  later: styles.stLater,
  paid: styles.stPaid,
  closed: styles.stLater,
};

/** Uma linha da lista: ícone, nome, quando vence, selo, valor e o botão grande "Já paguei". */
export function BillRow({ view, monthKey, palette, dark, onPay, onEdit }: BillRowProps) {
  const { bill, state, day } = view;
  // createElement: o ícone vem de uma tabela (luz, água…), não é um componente novo a cada render
  const icon = createElement(billIcon(bill), { size: 22 });
  const color = catColor(bill.category, palette, dark);
  const date = `${String(day).padStart(2, '0')}/${monthKey.slice(5)}`;
  const when =
    state === 'today' ? `Vence hoje, ${date}` : state === 'late' || state === 'paid' || state === 'closed' ? `Venceu dia ${date}` : `Vence dia ${date}`;
  const strong = state === 'late' || state === 'today';

  return (
    <li className={`${styles.row} ${ROW_CLASS[state] ?? ''}`}>
      <span className={styles.rowIcon} style={{ color, background: `color-mix(in srgb, ${color} 14%, transparent)` }} aria-hidden="true">
        {icon}
      </span>
      <div className={styles.rowInfo}>
        <b>{bill.title}</b>
        <small>
          {when} · {categoryById(bill.category).label}
        </small>
      </div>
      <span className={`${styles.status} ${PILL_CLASS[state]}`}>
        {state === 'late' && <LuCircleAlert size={15} aria-hidden="true" />}
        {state === 'today' && <LuClock size={15} aria-hidden="true" />}
        {state === 'paid' && <LuCheck size={15} aria-hidden="true" />}
        {stateLabel(view)}
      </span>
      <span className={`${styles.rowValue} ${state === 'paid' ? styles.rowValuePaid : ''}`}>{brl(bill.value)}</span>
      <div className={styles.rowActions}>
        {isOpen(state) && (
          <button
            type="button"
            className={strong ? styles.payMain : styles.payOutline}
            onClick={() => onPay(bill.id)}
            aria-label={`Já paguei ${bill.title}`}
          >
            <LuCheck size={18} aria-hidden="true" /> Já paguei
          </button>
        )}
        <button type="button" className={styles.editBtn} onClick={() => onEdit(bill.id)} aria-label={`Editar ${bill.title}`} title="Editar">
          <LuPencil size={17} aria-hidden="true" />
          {!isOpen(state) && <span>Editar</span>}
        </button>
      </div>
    </li>
  );
}
