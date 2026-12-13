import { useCallback, useEffect, useRef } from 'react';
import { useFinance } from '../context/FinanceContext';
import { useTransactions } from '../context/TransactionsContext';
import type { FixedBillItem } from '../types/auth';
import { toIsoDate } from '../utils/dates';

/**
 * "Já paguei" / "Pagar" de um boleto: marca o mês como pago E lança a despesa em Transações,
 * para "Saiu", limites e Insights baterem com a aba de Boletos. Desmarcar tira o lançamento.
 * Se o boleto já tem lançamento no mês (contas antigas, seed), não cria outro.
 *
 * @example const setPaid = useBillPayment(); setPaid(bill, '2026-11', true);
 */
export function useBillPayment() {
  const { fixedBills, saveFixedBills } = useFinance();
  const { transactions, addTransaction, removeTransaction } = useTransactions();
  // Sempre a lista mais recente: o "Desfazer" do aviso roda depois, com a despesa já lançada.
  const latest = useRef({ fixedBills, transactions, saveFixedBills });
  useEffect(() => {
    latest.current = { fixedBills, transactions, saveFixedBills };
  }, [fixedBills, transactions, saveFixedBills]);

  return useCallback(
    (bill: FixedBillItem, monthKey: string, paid: boolean) => {
      const { fixedBills, transactions, saveFixedBills } = latest.current;
      saveFixedBills(fixedBills.map((b) => (b.id === bill.id ? { ...b, paidMonth: paid ? monthKey : undefined } : b)));

      const existing = transactions.find(
        (t) => t.kind === 'despesa' && t.method === 'boleto' && t.description === bill.title && t.date.startsWith(monthKey),
      );
      if (paid && !existing) {
        const today = toIsoDate(new Date());
        const [y, m] = monthKey.split('-').map(Number);
        const lastDay = new Date(y, m, 0).getDate();
        // Mês atual: lança com a data de hoje; mês passado: no dia do vencimento.
        const date = today.startsWith(monthKey) ? today : `${monthKey}-${String(Math.min(bill.dueDay, lastDay)).padStart(2, '0')}`;
        addTransaction({
          kind: 'despesa',
          amount: bill.value,
          date,
          description: bill.title,
          category: bill.category || 'casa',
          method: 'boleto',
          impulse: false,
        });
      } else if (!paid && existing) {
        removeTransaction(existing.id);
      }
    },
    [addTransaction, removeTransaction],
  );
}
