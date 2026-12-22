import { useEffect, useId, useRef, useState } from 'react';
import { LuCheck, LuLandmark, LuPencil, LuPiggyBank, LuSparkles, LuWallet, LuZap } from 'react-icons/lu';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, PAYMENT_METHODS, suggestCategory } from '../../data/transactionCategories';
import { toIsoDate } from '../../utils/dates';
import type { PaletteId } from '../../types/prefs';
import type { PaymentMethod, TransactionInput, TransactionKind } from '../../types/transactions';
import { catColor } from './transactionUtils';
import { apiRequest } from '../../services/apiClient';
import { SelectMenu, type SelectOption } from '../../components/ui/SelectMenu';
import { DatePicker } from '../../components/ui/DatePicker';
import { AmountField } from '../../components/ui/AmountField';
import styles from './Transactions.module.css';
import { Button } from '../../components/ui/Button';

interface Props {
  /** Valores iniciais (edição) ou só o tipo (nova receita/despesa). */
  initial?: Partial<TransactionInput>;
  /** "quick" = cartão "Registro rápido" (3 toques); "full" = janela de nova/editar transação. */
  variant: 'quick' | 'full';
  palette: PaletteId;
  dark: boolean;
  onSave: (input: TransactionInput) => void;
  onCancel?: () => void;
  autoFocus?: boolean;
}

export function TransactionForm({ initial, variant, palette, dark, onSave, onCancel, autoFocus }: Props) {
  const uid = useId();
  const amountRef = useRef<HTMLInputElement>(null);
  const editing = initial?.amount !== undefined;

  const [kind, setKind] = useState<TransactionKind>(initial?.kind ?? 'despesa');
  const [cents, setCents] = useState(() => Math.round((initial?.amount ?? 0) * 100));
  const [category, setCategory] = useState(initial?.category ?? '');
  /** true quando a pessoa escolheu a categoria no grid (senão a descrição sugere sozinha). */
  const [catTouched, setCatTouched] = useState(Boolean(initial?.category));
  const [date, setDate] = useState(initial?.date ?? toIsoDate(new Date()));
  const [description, setDescription] = useState(initial?.description ?? '');
  // Enriquecimento do comerciante (Firecrawl): "IFOOD*1234" → "iFood" + categoria sugerida
  const [merchant, setMerchant] = useState<{ loading: boolean; found?: { name: string; url: string }; notFound?: boolean }>({
    loading: false,
  });

  const identifyMerchant = async () => {
    const query = description.trim();
    if (query.length < 3 || merchant.loading) return;
    setMerchant({ loading: true });
    try {
      const info = await apiRequest<{ name: string; url: string; suggestedCategory?: string }>(
        `/market/merchant?name=${encodeURIComponent(query)}`,
      );
      setDescription(info.name);
      if (info.suggestedCategory && !catTouched) setCategory(info.suggestedCategory);
      setMerchant({ loading: false, found: { name: info.name, url: info.url } });
    } catch {
      setMerchant({ loading: false, notFound: true });
    }
  };
  const [method, setMethod] = useState<PaymentMethod>(initial?.method ?? (initial?.kind === 'receita' ? 'pix' : 'debito'));
  const [impulse, setImpulse] = useState(initial?.impulse ?? false);
  const [recurring, setRecurring] = useState(initial?.recurring ?? false);
  const [accountId, setAccountId] = useState(initial?.accountId ?? '');
  // Contas do usuário: a 1ª é a principal (o servidor usa ela quando nenhuma é escolhida)
  const [accounts, setAccounts] = useState<SelectOption<string>[]>([]);
  useEffect(() => {
    apiRequest<{ items: { id: string; name: string; type?: string }[] }>('/accounts')
      .then((r) =>
        setAccounts(
          (r.items ?? []).map((a) => ({
            id: a.id,
            label: a.name,
            icon: a.type === 'savings' ? LuPiggyBank : a.type === 'wallet' ? LuWallet : LuLandmark,
          })),
        ),
      )
      .catch(() => {});
  }, []);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    if (autoFocus) amountRef.current?.focus();
  }, [autoFocus]);

  const categories = kind === 'despesa' ? EXPENSE_CATEGORIES : INCOME_CATEGORIES;
  const amountError = tried && cents <= 0 ? 'Digite um valor maior que zero.' : '';
  const categoryError = tried && !category ? 'Escolha uma categoria.' : '';
  const today = toIsoDate(new Date());

  const switchKind = (k: TransactionKind) => {
    if (k === kind) return;
    setKind(k);
    setCategory('');
    setCatTouched(false);
    setImpulse(false);
    setMethod(k === 'receita' ? 'pix' : 'debito');
  };

  const reset = () => {
    setCents(0);
    setCategory('');
    setCatTouched(false);
    setDescription('');
    setDate(toIsoDate(new Date()));
    setImpulse(false);
    setTried(false);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (cents <= 0 || !category) {
      (cents <= 0 ? amountRef.current : document.getElementById(`${uid}-cat`))?.focus();
      return;
    }
    const label = categories.find((c) => c.id === category)?.label ?? '';
    onSave({
      kind,
      amount: cents / 100,
      category,
      date: date || today,
      description: description.trim() || label,
      method,
      impulse: kind === 'despesa' && impulse,
      recurring,
      accountId: accountId || undefined,
    });
    if (variant === 'quick') reset();
  };

  const step = cents > 0 ? (category ? 3 : 2) : 1;
  const kindLabel = kind === 'despesa' ? 'despesa' : 'receita';

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      {variant === 'quick' && (
        <div className={styles.steps3} aria-hidden="true">
          <span className={step >= 1 ? styles.stepOn : ''} />
          <span className={step >= 2 ? styles.stepOn : ''} />
          <span className={step >= 3 ? styles.stepOn : ''} />
        </div>
      )}

      <div className={styles.kindSwitch} role="radiogroup" aria-label="Tipo de transação">
        <button
          type="button"
          role="radio"
          aria-checked={kind === 'receita'}
          className={kind === 'receita' ? styles.kindIncome : ''}
          onClick={() => switchKind('receita')}
        >
          + Receita
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={kind === 'despesa'}
          className={kind === 'despesa' ? styles.kindExpense : ''}
          onClick={() => switchKind('despesa')}
        >
          − Despesa
        </button>
      </div>

      <AmountField
        ref={amountRef}
        id={`${uid}-amount`}
        label="1 · Quanto foi?"
        cents={cents}
        onCentsChange={setCents}
        invalid={!!amountError}
        describedBy={amountError ? `${uid}-amount-err` : undefined}
      />
      {amountError && (
        <p id={`${uid}-amount-err`} className={styles.errorText} role="alert">
          {amountError}
        </p>
      )}

      <div className={styles.label} id={`${uid}-cat-label`}>
        2 · Em quê?{' '}
        {category && !catTouched && <span className={styles.labelHint}>(sugestão automática)</span>}
      </div>
      <div
        id={`${uid}-cat`}
        tabIndex={-1}
        className={`${styles.catGrid} ${kind === 'receita' ? styles.catGridIncome : ''}`}
        role="radiogroup"
        aria-labelledby={`${uid}-cat-label`}
      >
        {categories.map((c) => {
          const color = catColor(c.id, palette, dark);
          const Icon = c.icon;
          return (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={category === c.id}
              className={`${styles.catBtn} ${category === c.id ? styles.catBtnOn : ''}`}
              onClick={() => {
                setCategory(c.id);
                setCatTouched(true);
              }}
            >
              <span className={styles.catIcon} style={{ background: `${color}22`, color }}>
                <Icon size={16} />
              </span>
              {c.label}
            </button>
          );
        })}
      </div>
      {categoryError && (
        <p className={styles.errorText} role="alert">
          {categoryError}
        </p>
      )}

      <div className={styles.metaRow}>
        <DatePicker value={date || today} max={today} onChange={setDate} />
        <label className={styles.metaField}>
          <LuPencil size={16} aria-hidden="true" />
          <span className={styles.srOnly}>Descrição</span>
          <input
            type="text"
            placeholder="Descrição (opcional)"
            maxLength={60}
            value={description}
            onChange={(e) => {
              const text = e.target.value;
              setDescription(text);
              setMerchant({ loading: false });
              // Categorização automática: enquanto a pessoa não escolheu no grid,
              // a descrição decide a categoria (o mesmo mapa do servidor).
              if (!catTouched) setCategory(suggestCategory(text, kind));
            }}
          />
        </label>
        {description.trim().length >= 3 && (
          <button
            type="button"
            className={styles.merchantBtn}
            onClick={identifyMerchant}
            disabled={merchant.loading}
            title="Descobrir o comerciante na web (Firecrawl)"
          >
            <LuSparkles size={13} aria-hidden="true" />
            {merchant.loading ? 'Buscando…' : 'Identificar'}
          </button>
        )}
      </div>
      {merchant.found && (
        <p className={styles.merchantFound}>
          {merchant.found.name} ·{' '}
          <a href={merchant.found.url} target="_blank" rel="noreferrer">
            site oficial
          </a>
        </p>
      )}
      {merchant.notFound && <p className={styles.merchantFound}>Comerciante não identificado.</p>}

      {variant === 'full' && (
        <SelectMenu
          label={kind === 'receita' ? 'Como recebeu?' : 'Como pagou?'}
          value={method}
          options={PAYMENT_METHODS}
          onChange={setMethod}
        />
      )}

      {/* Só pergunta a conta quando há mais de uma para escolher (#47) */}
      {variant === 'full' && accounts.length > 1 && (
        <SelectMenu
          label="Em qual conta?"
          value={accounts.some((a) => a.id === accountId) ? accountId : accounts[0].id}
          options={accounts}
          onChange={setAccountId}
        />
      )}

      <label className={styles.impulseBox}>
        <span>
          <b>Repetir todo mês</b>
          <small>Conta fixa? O Paggo lança sozinho nos próximos meses</small>
        </span>
        <input type="checkbox" role="switch" checked={recurring} onChange={(e) => setRecurring(e.target.checked)} />
        <span className={styles.switch} aria-hidden="true" />
      </label>

      {kind === 'despesa' && (
        <label className={styles.impulseBox}>
          <span className={styles.impulseIcon} aria-hidden="true">
            <LuZap size={17} />
          </span>
          <span>
            <b>Foi por impulso?</b>
            <small>Ajuda a ver quanto sai sem planejar</small>
          </span>
          <input type="checkbox" role="switch" checked={impulse} onChange={(e) => setImpulse(e.target.checked)} />
          <span className={styles.switch} aria-hidden="true" />
        </label>
      )}

      <div className={styles.formActions}>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <Button variant="primary" className={styles.btnSave} type="submit">
          <LuCheck size={19} />{' '}
          {variant === 'quick' ? `3 · Salvar ${kindLabel}` : editing ? 'Salvar alterações' : `Salvar ${kindLabel}`}
        </Button>
      </div>
    </form>
  );
}
