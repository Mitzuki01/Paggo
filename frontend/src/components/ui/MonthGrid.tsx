import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { LuChevronLeft, LuChevronRight } from 'react-icons/lu';
import { MONTHS_LOWER } from '../../utils/dates';

/** Um mês: ano e mês de 0 (janeiro) a 11 (dezembro). */
export interface MonthYear {
  y: number;
  m: number;
}

/** Classes de cada parte: cada tela mantém o seu visual (topo do app, onboarding…). */
export interface MonthGridClasses {
  head: string;
  nav: string;
  year: string;
  grid: string;
  month: string;
  /** Mês escolhido. */
  on: string;
  /** Mês de hoje, quando não é o escolhido (opcional). */
  now?: string;
}

const before = (a: MonthYear, b: MonthYear) => a.y < b.y || (a.y === b.y && a.m < b.m);

/**
 * Ano com setas + grade dos 12 meses: o seletor de mês do Paggo, usado no topo do app (mês que a
 * tela mostra) e no onboarding (prazo da meta). Antes cada um tinha a sua cópia (#20).
 *
 * Ao abrir, o foco vai para o mês escolhido (ou o primeiro que dá para escolher).
 * Teclado: setas andam pelos meses (passando de ano), Enter escolhe, Esc chama `onClose`.
 */
export function MonthGrid({
  value,
  min,
  max,
  today,
  labels,
  classes,
  onPick,
  onClose,
}: {
  value: MonthYear | null;
  /** Primeiro mês que pode ser escolhido (inclusive). Sem ele, o passado fica livre. */
  min?: MonthYear;
  /** Último mês que pode ser escolhido (inclusive). Sem ele, o futuro fica livre. */
  max?: MonthYear;
  /** Mês de hoje, destacado com `classes.now`. */
  today?: MonthYear;
  /** Nome curto de cada mês na grade ("Jan" ou "jan"). */
  labels: readonly string[];
  classes: MonthGridClasses;
  onPick: (y: number, m: number) => void;
  onClose: () => void;
}) {
  const [year, setYear] = useState(() => value?.y ?? today?.y ?? min?.y ?? new Date().getFullYear());
  const gridRef = useRef<HTMLDivElement>(null);
  const disabled = (y: number, m: number) => Boolean((min && before({ y, m }, min)) || (max && before(max, { y, m })));

  useEffect(() => {
    // Primeiro o mês escolhido; se não houver (ou estiver bloqueado), o primeiro que dá para escolher
    const grid = gridRef.current;
    const target =
      grid?.querySelector<HTMLButtonElement>('[aria-pressed="true"]:not(:disabled)') ??
      grid?.querySelector<HTMLButtonElement>('button:not(:disabled)');
    target?.focus();
  }, []);

  const moveFocus = (e: KeyboardEvent<HTMLButtonElement>, m: number) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    const delta = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 } as Record<string, number>)[e.key];
    if (delta === undefined) return;
    e.preventDefault();
    let target = m + delta;
    let y = year;
    if (target < 0) {
      y -= 1;
      target += 12;
    } else if (target > 11) {
      y += 1;
      target -= 12;
    }
    if (disabled(y, target)) return;
    if (y !== year) setYear(y);
    requestAnimationFrame(() => gridRef.current?.querySelector<HTMLButtonElement>(`button[data-month="${target}"]`)?.focus());
  };

  return (
    <>
      <div className={classes.head}>
        <button
          type="button"
          className={classes.nav}
          onClick={() => setYear((y) => y - 1)}
          disabled={Boolean(min && year <= min.y)}
          aria-label="Ano anterior"
        >
          <LuChevronLeft size={18} />
        </button>
        <strong className={classes.year} aria-live="polite">
          {year}
        </strong>
        <button
          type="button"
          className={classes.nav}
          onClick={() => setYear((y) => y + 1)}
          disabled={Boolean(max && year >= max.y)}
          aria-label="Próximo ano"
        >
          <LuChevronRight size={18} />
        </button>
      </div>

      <div className={classes.grid} ref={gridRef}>
        {labels.map((label, m) => {
          const on = value?.y === year && value.m === m;
          const isNow = !on && today?.y === year && today.m === m;
          return (
            <button
              key={label}
              type="button"
              data-month={m}
              className={`${classes.month} ${on ? classes.on : ''} ${isNow && classes.now ? classes.now : ''}`}
              disabled={disabled(year, m)}
              aria-pressed={on}
              aria-label={`${MONTHS_LOWER[m]} de ${year}`}
              onKeyDown={(e) => moveFocus(e, m)}
              onClick={() => onPick(year, m)}
            >
              {label}
            </button>
          );
        })}
      </div>
    </>
  );
}
