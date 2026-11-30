import { useState } from 'react';
import { LuCheck, LuTrash2 } from 'react-icons/lu';
import type { FixedBillItem } from '../../../../types/auth';
import { EXPENSE_CATEGORIES } from '../../../../data/transactionCategories';
import { AmountField } from '../../../../components/ui/AmountField';
import { SelectMenu } from '../../../../components/ui/SelectMenu';
import { DayField } from './DayField';
import txStyles from '../../Transactions.module.css';
import styles from '../../Bills.module.css';

export interface BillFormProps {
  /** Sem boleto = cadastro novo. */
  bill?: FixedBillItem;
  onSave: (data: Pick<FixedBillItem, 'title' | 'value' | 'dueDay' | 'category'>) => void;
  onRemove?: () => void;
  onCancel: () => void;
}

const CATEGORY_OPTIONS = EXPENSE_CATEGORIES.map((c) => ({ id: c.id, label: c.label, icon: c.icon, color: c.color }));

/** Novo boleto / editar boleto: nome, valor, dia que vence e categoria. */
export function BillForm({ bill, onSave, onRemove, onCancel }: BillFormProps) {
  const [title, setTitle] = useState(bill?.title ?? '');
  const [cents, setCents] = useState(Math.round((bill?.value ?? 0) * 100));
  const [dueDay, setDueDay] = useState(bill?.dueDay ?? 10);
  const [category, setCategory] = useState(bill?.category ?? 'casa');
  const [tried, setTried] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const titleError = !title.trim() ? 'Escreva o nome do boleto. Ex.: Conta de luz.' : '';
  const valueError = cents <= 0 ? 'Diga o valor do boleto.' : '';

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (titleError || valueError) return;
    onSave({ title: title.trim(), value: cents / 100, dueDay, category });
  };

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <label className={styles.fieldLabel} htmlFor="bill-title">
        Nome do boleto
      </label>
      <input
        id="bill-title"
        className={`${styles.textInput} ${tried && titleError ? styles.inputError : ''}`}
        value={title}
        placeholder="Ex.: Conta de luz"
        maxLength={60}
        autoComplete="off"
        onChange={(e) => setTitle(e.target.value)}
        aria-invalid={tried && !!titleError}
        aria-describedby={tried && titleError ? 'bill-title-error' : undefined}
        data-autofocus
      />
      {tried && titleError && (
        <p id="bill-title-error" className={txStyles.errorText}>
          {titleError}
        </p>
      )}

      <div className={styles.formSpace}>
        <AmountField
          id="bill-value"
          label="Valor"
          cents={cents}
          onCentsChange={setCents}
          invalid={tried && !!valueError}
          describedBy={tried && valueError ? 'bill-value-error' : undefined}
        />
        {tried && valueError && (
          <p id="bill-value-error" className={txStyles.errorText}>
            {valueError}
          </p>
        )}
      </div>

      <div className={styles.formRow}>
        <DayField id="bill-day" label="Dia que vence" value={dueDay} onChange={setDueDay} />
        {/* O SelectMenu já escreve "Categoria" dentro do botão; o recuo alinha com o campo do dia */}
        <div className={`${styles.formCol} ${styles.selectAlign}`}>
          <SelectMenu label="Categoria" value={category} options={CATEGORY_OPTIONS} onChange={setCategory} />
        </div>
      </div>

      {confirmRemove ? (
        <div className={styles.removeBox} role="alert">
          <p>
            Remover <b>{bill?.title}</b>? Ele some da lista de todos os meses.
          </p>
          <div className={txStyles.formActions}>
            <button type="button" className={txStyles.btnGhost} onClick={() => setConfirmRemove(false)}>
              Não, manter
            </button>
            <button type="button" className={txStyles.btnDanger} onClick={onRemove}>
              <LuTrash2 size={17} /> Sim, remover
            </button>
          </div>
        </div>
      ) : (
        <div className={txStyles.formActions}>
          {onRemove ? (
            <button type="button" className={txStyles.btnGhost} onClick={() => setConfirmRemove(true)}>
              <LuTrash2 size={17} /> Remover
            </button>
          ) : (
            <button type="button" className={txStyles.btnGhost} onClick={onCancel}>
              Cancelar
            </button>
          )}
          <button type="submit" className={txStyles.btnPrimary}>
            <LuCheck size={18} /> {bill ? 'Salvar boleto' : 'Adicionar boleto'}
          </button>
        </div>
      )}
    </form>
  );
}
