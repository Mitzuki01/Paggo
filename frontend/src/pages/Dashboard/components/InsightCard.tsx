import { useState } from 'react';
import { motion } from 'motion/react';
import { LuSparkles } from 'react-icons/lu';
import { useGoals } from '../../../hooks/useGoals';
import { sendWhatsAppReminderRemote } from '../../../services/authService';
import { suggestedSaving } from '../../../services/aiService';
import { brl } from '../../../utils/format';
import { MONTHS_LOWER, parseIsoMonth } from '../../../utils/dates';
import { fade } from '../../../components/animations/fade';
import styles from '../Dashboard.module.css';

type Goal = ReturnType<typeof useGoals>['totals']['active'][number];

/**
 * "Insight da IA": a meta mais próxima de terminar e quanto guardar por mês para chegar lá.
 * "Criar lembrete" manda o lembrete da meta no WhatsApp (Nvoip).
 */
export function InsightCard({ focusGoal, totalIn }: { focusGoal: Goal | undefined; totalIn: number }) {
  const [reminder, setReminder] = useState<{ state: 'idle' | 'sending' | 'sent' | 'error'; msg: string }>({
    state: 'idle',
    msg: '',
  });
  const sendSavingReminder = async () => {
    setReminder({ state: 'sending', msg: '' });
    try {
      await sendWhatsAppReminderRemote('saving');
      setReminder({ state: 'sent', msg: 'Lembrete enviado no seu WhatsApp!' });
    } catch (err) {
      setReminder({
        state: 'error',
        msg: err instanceof Error ? err.message : 'Não consegui enviar o lembrete agora.',
      });
    }
  };
  // Meta sem prazo: 10% da renda por mês, a mesma sugestão do plano da IA
  const noDeadlineSaving = focusGoal ? suggestedSaving(focusGoal.left, totalIn) : 0;
  const monthsToGoal = noDeadlineSaving > 0 ? Math.ceil(focusGoal!.left / noDeadlineSaving) : 0;
  // Com prazo, o insight usa o mesmo valor por mês da tela de Metas e do plano da IA
  const focusDeadline = focusGoal?.deadline ? parseIsoMonth(focusGoal.deadline) : null;
  return (
    <motion.article {...fade(5)} className={`${styles.card} ${styles.insight}`}>
      <span className={styles.insightTag}>
        <LuSparkles size={15} /> INSIGHT DA IA
      </span>
      {focusGoal && focusGoal.perMonth > 0 && focusDeadline ? (
        <p>
          Guardando <b>{brl(focusGoal.perMonth, 0)}</b> por mês, o cofrinho <b>{focusGoal.title}</b> fica completo em{' '}
          <b>
            {MONTHS_LOWER[focusDeadline.m]} de {focusDeadline.y}
          </b>
          .
        </p>
      ) : focusGoal ? (
        <p>
          Se guardar <b>{brl(noDeadlineSaving, 0)}</b> por mês, o cofrinho <b>{focusGoal.title}</b> fica completo em{' '}
          <b>
            {monthsToGoal} {monthsToGoal === 1 ? 'mês' : 'meses'}
          </b>
          .
        </p>
      ) : (
        <p>Todos os seus cofrinhos estão completos. Que tal criar uma nova meta?</p>
      )}
      <button
        type="button"
        className={styles.insightBtn}
        disabled={reminder.state === 'sending'}
        onClick={() => void sendSavingReminder()}
      >
        {reminder.state === 'sending' ? 'Enviando…' : reminder.state === 'sent' ? 'Lembrete enviado' : 'Criar lembrete'}
      </button>
      {reminder.state === 'sent' && <small className={`${styles.insightNote} ${styles.insightNoteOk}`}>{reminder.msg}</small>}
      {reminder.state === 'error' && <small className={`${styles.insightNote} ${styles.insightNoteErr}`} role="alert">{reminder.msg}</small>}
    </motion.article>
  );
}
