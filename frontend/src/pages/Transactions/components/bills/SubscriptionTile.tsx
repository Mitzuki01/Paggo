import { LuCheck, LuPencil, LuTag } from 'react-icons/lu';
import type { SubscriptionItem } from '../../../../types/auth';
import { brl } from '../../../../utils/format';
import { SERVICE_COLOR, SERVICE_LABEL, ddmm, nextCharge, priceCheck, type OfficialPrices } from '../../../../utils/billUtils';
import styles from '../../Bills.module.css';

export interface SubscriptionTileProps {
  sub: SubscriptionItem;
  prices: OfficialPrices;
  onEdit: (id: string) => void;
}

/** Cartão de uma assinatura: preço por mês e por ano, próxima cobrança e se existe plano oficial mais barato. */
export function SubscriptionTile({ sub, prices, onEdit }: SubscriptionTileProps) {
  const check = priceCheck(sub, prices);
  const color = sub.color || SERVICE_COLOR[sub.service];
  const initial = (sub.service === 'other' ? sub.name : SERVICE_LABEL[sub.service]).trim()[0]?.toUpperCase() ?? '?';
  const label = sub.service === 'other' ? 'Assinatura' : SERVICE_LABEL[sub.service];

  return (
    <li className={`${styles.sub} ${check?.kind === 'cheaper' ? styles.subWarn : ''}`}>
      <div className={styles.subTop}>
        <span className={styles.brand} style={{ background: color }} aria-hidden="true">
          {initial}
        </span>
        <div className={styles.subName}>
          <b>{sub.name}</b>
          <small>{label}</small>
        </div>
        <button type="button" className={styles.editBtn} onClick={() => onEdit(sub.id)} aria-label={`Editar ${sub.name}`} title="Editar">
          <LuPencil size={17} aria-hidden="true" />
        </button>
      </div>

      <p className={styles.subPrice}>
        {brl(sub.price)} <span>por mês</span>
      </p>
      <div className={styles.subMeta}>
        <span>
          Próxima cobrança <b>{ddmm(nextCharge(sub.dueDay))}</b>
        </span>
        <span>
          <b>{brl(sub.price * 12)}</b> por ano
        </span>
      </div>

      {check?.kind === 'cheaper' && (
        <p className={`${styles.note} ${styles.noteWarn}`}>
          <LuTag size={20} aria-hidden="true" />
          <span>
            Tem um plano mais barato: <b>{check.plan}, {brl(check.price)}</b>. Trocando, sobram <b>{brl(check.saves)} por mês</b>.
          </span>
        </p>
      )}
      {check?.kind === 'ok' && (
        <p className={`${styles.note} ${styles.noteOk}`}>
          <LuCheck size={20} aria-hidden="true" />
          <span>
            <b>Preço certo.</b> Você já paga o plano mais barato.
          </span>
        </p>
      )}
    </li>
  );
}
