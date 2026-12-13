import { useState } from 'react';
import { LuCheck, LuTrash2 } from 'react-icons/lu';
import type { SubscriptionItem } from '../../../../types/auth';
import { AmountField } from '../../../../components/ui/AmountField';
import { brl } from '../../../../utils/format';
import { SERVICE_COLOR, SERVICE_LABEL, officialPlans, type OfficialPrices } from '../../../../utils/billUtils';
import { DayField } from './DayField';
import txStyles from '../../Transactions.module.css';
import styles from '../../Bills.module.css';

export interface SubscriptionFormProps {
  sub?: SubscriptionItem;
  prices: OfficialPrices;
  onSave: (data: Pick<SubscriptionItem, 'name' | 'price' | 'dueDay' | 'service' | 'color'>) => void;
  onRemove?: () => void;
  onCancel: () => void;
}

const SERVICES = Object.keys(SERVICE_LABEL) as SubscriptionItem['service'][];

/** Nova assinatura / editar: serviço, plano (preenche nome e preço oficial), valor e dia da cobrança. */
export function SubscriptionForm({ sub, prices, onSave, onRemove, onCancel }: SubscriptionFormProps) {
  const [service, setService] = useState<SubscriptionItem['service']>(sub?.service ?? 'netflix');
  const [name, setName] = useState(sub?.name ?? '');
  const [cents, setCents] = useState(Math.round((sub?.price ?? 0) * 100));
  const [dueDay, setDueDay] = useState(sub?.dueDay ?? 10);
  const [tried, setTried] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const plans = officialPlans(service, prices);
  const nameError = !name.trim() ? 'Escreva o nome. Ex.: Netflix Padrão.' : '';
  const valueError = cents <= 0 ? 'Diga quanto é cobrado por mês.' : '';

  const pickService = (s: SubscriptionItem['service']) => {
    setService(s);
    // Troca o nome sugerido só se a pessoa ainda não escreveu outro
    if (!name.trim() || SERVICES.some((x) => name.startsWith(SERVICE_LABEL[x]))) setName(s === 'other' ? '' : SERVICE_LABEL[s]);
  };

  const pickPlan = (plan: string, price: number) => {
    setName(`${SERVICE_LABEL[service]} ${plan}`);
    setCents(Math.round(price * 100));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (nameError || valueError) return;
    onSave({ name: name.trim(), price: cents / 100, dueDay, service, color: SERVICE_COLOR[service] });
  };

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <span className={styles.fieldLabel} id="sub-service-label">
        Qual serviço?
      </span>
      <div className={styles.serviceGrid} role="radiogroup" aria-labelledby="sub-service-label">
        {SERVICES.map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={service === s}
            className={`${styles.serviceBtn} ${service === s ? styles.serviceOn : ''}`}
            onClick={() => pickService(s)}
          >
            <span className={styles.brandSmall} style={{ background: SERVICE_COLOR[s] }} aria-hidden="true">
              {s === 'other' ? '+' : SERVICE_LABEL[s][0]}
            </span>
            {SERVICE_LABEL[s]}
          </button>
        ))}
      </div>

      {plans.length > 0 && (
        <>
          <span className={styles.fieldLabel}>Planos e preços oficiais (toque para usar)</span>
          <div className={styles.planChips}>
            {plans.map(([plan, price]) => (
              <button key={plan} type="button" className={txStyles.chip} onClick={() => pickPlan(plan, price)}>
                {plan} · {brl(price)}
              </button>
            ))}
          </div>
        </>
      )}

      <label className={styles.fieldLabel} htmlFor="sub-name">
        Nome
      </label>
      <input
        id="sub-name"
        className={`${styles.textInput} ${tried && nameError ? styles.inputError : ''}`}
        value={name}
        placeholder="Ex.: Netflix Padrão"
        maxLength={60}
        autoComplete="off"
        onChange={(e) => setName(e.target.value)}
        aria-invalid={tried && !!nameError}
        aria-describedby={tried && nameError ? 'sub-name-error' : undefined}
      />
      {tried && nameError && (
        <p id="sub-name-error" className={txStyles.errorText}>
          {nameError}
        </p>
      )}

      <div className={styles.formRow}>
        <div className={styles.formCol}>
          <AmountField
            id="sub-value"
            label="Valor por mês"
            cents={cents}
            onCentsChange={setCents}
            invalid={tried && !!valueError}
            describedBy={tried && valueError ? 'sub-value-error' : undefined}
          />
          {tried && valueError && (
            <p id="sub-value-error" className={txStyles.errorText}>
              {valueError}
            </p>
          )}
        </div>
        <DayField id="sub-day" label="Dia da cobrança" value={dueDay} onChange={setDueDay} />
      </div>

      {confirmRemove ? (
        <div className={styles.removeBox} role="alert">
          <p>
            Remover <b>{sub?.name}</b> da lista? Isso não cancela a assinatura no serviço, só tira do Paggo.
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
            <LuCheck size={18} /> {sub ? 'Salvar assinatura' : 'Adicionar assinatura'}
          </button>
        </div>
      )}
    </form>
  );
}
