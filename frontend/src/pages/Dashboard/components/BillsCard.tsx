import { motion } from 'motion/react';
import { LuSparkles } from 'react-icons/lu';
import { GoArrowRight } from 'react-icons/go';
import { useFinance } from '../../../context/FinanceContext';
import { useBillPayment } from '../../../hooks/useBillPayment';
import { brl } from '../../../utils/format';
import { fade } from '../../../components/animations/fade';
import { SUB_ICONS, billIcon, billStatusText } from '../dashboardUtils';
import styles from '../Dashboard.module.css';

/** "Contas do mês": os 3 boletos mais urgentes (com "Pagar") e o resumo das assinaturas no rodapé. */
export function BillsCard({ onOpenBills }: { onOpenBills?: () => void }) {
  const { fixedBills, subscriptions } = useFinance();
  const setBillPaid = useBillPayment();
  // Boletos do mais urgente (vencido há mais dias) ao mais distante; 3 cabem com o rodapé das assinaturas
  const bills = [...fixedBills]
    .sort((a, b) => billStatusText(a).days - billStatusText(b).days)
    .slice(0, 3);
  const subsTotal = subscriptions.reduce((acc, s) => acc + (s.price || 0), 0);
  return (
    <motion.article {...fade(8)} className={`${styles.card} ${styles.listCard} ${styles.billsCard}`}>
      <header className={styles.cardHead}>
        <h3>Contas do mês</h3>
        <button type="button" className={styles.link} onClick={onOpenBills}>
          Ver todas <GoArrowRight size={14} />
        </button>
      </header>
      {bills.length === 0 && <p className={styles.empty}>Nenhum boleto cadastrado.</p>}
      {bills.map((b) => {
        const { icon: Icon, color } = billIcon(b.title);
        const status = billStatusText(b);
        const thisMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
        const paid = b.paidMonth === thisMonth;
        return (
          <div key={b.id} className={styles.row}>
            <span className={styles.rowIcon} style={{ background: `${color}1f` }}>
              <Icon size={18} color={color} />
            </span>
            <div className={styles.rowText}>
              {b.title}
              <small className={status.cls}>{status.text}</small>
            </div>
            <span className={styles.rowValue}>{brl(b.value)}</span>
            <button
              type="button"
              className={`${styles.paidBtn} ${paid ? styles.paidBtnDone : ''}`}
              aria-pressed={paid}
              title={paid ? 'Desmarcar pagamento' : 'Marcar como pago'}
              onClick={() => setBillPaid(b, thisMonth, !paid)}
            >
              {paid ? 'Pago' : 'Pagar'}
            </button>
          </div>
        );
      })}
      {/* Assinaturas no rodapé: logos + total por mês */}
      {subscriptions.length > 0 && (
        <button type="button" className={styles.subsFooter} onClick={onOpenBills} title="Ver as assinaturas">
          <span className={styles.subsLogos} aria-hidden="true">
            {subscriptions.slice(0, 4).map((s) => {
              const meta = SUB_ICONS[s.service] || { icon: LuSparkles, color: s.color || '#7c3aed' };
              const Icon = meta.icon;
              return (
                <span key={s.id} className={styles.subLogo}>
                  <Icon size={16} color={meta.color} />
                </span>
              );
            })}
          </span>
          <span className={styles.subsTotal}>
            {subscriptions.length} {subscriptions.length === 1 ? 'assinatura' : 'assinaturas'}
            <b>{brl(subsTotal)}/mês</b>
          </span>
        </button>
      )}
    </motion.article>
  );
}
