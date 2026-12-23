import React, { useLayoutEffect, useRef, useState } from 'react';
import { LuCalendar } from 'react-icons/lu';
import { useDismiss } from '../../hooks/useDismiss';
import { MONTHS_SHORT_LOWER, parseIsoMonth, toIsoMonth } from '../../utils/dates';
import { MonthGrid } from '../../components/ui/MonthGrid';
import o from './Onboarding.module.css';

/** Quantos anos à frente o calendário deixa escolher. */
const MAX_YEARS = 10;

/**
 * Escolha de mês e ano no visual do Paggo (substitui o calendário do navegador,
 * que não segue o tema). Abre um cartão com o ano e os 12 meses.
 * Teclado: setas andam pelos meses, Enter escolhe, Esc fecha.
 */
export const MonthPicker: React.FC<{
  value: string | null;
  /** Primeiro mês que pode ser escolhido ("aaaa-mm"). */
  min: string;
  onChange: (value: string | null) => void;
}> = ({ value, min, onChange }) => {
  const minP = parseIsoMonth(min);
  const maxYear = minP.y + MAX_YEARS;
  const [open, setOpen] = useState(false);
  const [offset, setOffset] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const selected = value ? parseIsoMonth(value) : null;

  const close = (focusTrigger = true) => {
    setOpen(false);
    if (focusTrigger) triggerRef.current?.focus();
  };

  const toggle = () => setOpen((v) => !v);

  // Fecha ao clicar fora
  useDismiss(open, [wrapRef], () => setOpen(false));

  // Mantém o cartão dentro da tela (no celular o botão pode estar perto da borda)
  useLayoutEffect(() => {
    if (!open || !wrapRef.current || !popRef.current) return;
    const wrap = wrapRef.current.getBoundingClientRect();
    const width = popRef.current.offsetWidth;
    const margin = 12;
    const left = Math.min(0, window.innerWidth - margin - (wrap.left + width));
    setOffset(Math.max(left, margin - wrap.left));
    popRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [open]);

  const label = selected ? `${MONTHS_SHORT_LOWER[selected.m]} de ${selected.y}` : 'Escolher data';

  return (
    <div className={o.mpWrap} ref={wrapRef}>
      <button
        type="button"
        ref={triggerRef}
        className={`${o.chip} ${selected ? o.chipSel : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-pressed={Boolean(selected)}
        onClick={toggle}
      >
        <LuCalendar size={15} aria-hidden="true" />
        {label}
      </button>

      {open && (
        <div
          className={o.mp}
          ref={popRef}
          role="dialog"
          aria-label="Escolher mês e ano da meta"
          style={{ left: offset }}
          onKeyDown={(e) => e.key === 'Escape' && close()}
        >
          <MonthGrid
            value={selected}
            min={minP}
            max={{ y: maxYear, m: 11 }}
            labels={MONTHS_SHORT_LOWER}
            classes={{
              head: o.mpHead,
              nav: o.mpNav,
              year: o.mpYear,
              grid: o.mpGrid,
              month: o.mpMonth,
              on: o.mpOn,
            }}
            onPick={(y, m) => {
              onChange(toIsoMonth(y, m));
              close();
            }}
            onClose={close}
          />

          <div className={o.mpFoot}>
            <button
              type="button"
              className={o.mpLink}
              disabled={!selected}
              onClick={() => {
                onChange(null);
                close();
              }}
            >
              Limpar
            </button>
            <button type="button" className={o.mpLink} onClick={() => close()}>
              Fechar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
