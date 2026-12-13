import { LuMinus, LuPlus } from 'react-icons/lu';
import styles from '../../Bills.module.css';

export interface DayFieldProps {
  id: string;
  label: string;
  value: number;
  onChange: (day: number) => void;
}

const clampDay = (n: number) => Math.min(31, Math.max(1, Math.round(n) || 1));

/** "Dia que vence": número grande com − e + dos lados (mais fácil que um calendário para escolher só o dia). */
export function DayField({ id, label, value, onChange }: DayFieldProps) {
  return (
    <div className={styles.dayField}>
      <label htmlFor={id}>{label}</label>
      <div>
        <button type="button" onClick={() => onChange(clampDay(value - 1))} disabled={value <= 1} aria-label="Um dia antes">
          <LuMinus size={18} />
        </button>
        <input
          id={id}
          inputMode="numeric"
          value={value}
          onChange={(e) => onChange(clampDay(Number(e.target.value.replace(/\D/g, '').slice(0, 2))))}
          aria-describedby={`${id}-hint`}
        />
        <button type="button" onClick={() => onChange(clampDay(value + 1))} disabled={value >= 31} aria-label="Um dia depois">
          <LuPlus size={18} />
        </button>
      </div>
      <small id={`${id}-hint`}>Todo mês, no dia {value}</small>
    </div>
  );
}
