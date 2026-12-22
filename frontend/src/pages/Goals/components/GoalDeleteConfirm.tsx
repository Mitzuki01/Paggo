import { LuTrash2 } from 'react-icons/lu';
import { Modal } from '../../../components/ui/Modal';
import type { GoalView } from '../../../data/goalSummary';
import { brlInt } from '../../../utils/format';
import txStyles from '../../Transactions/Transactions.module.css';
import { Button } from '../../../components/ui/Button';

export interface GoalDeleteConfirmProps {
  goal: GoalView;
  onConfirm: () => void;
  onCancel: () => void;
}

/** "Excluir esta meta?" O foco começa no Cancelar, para ninguém apagar sem querer. */
export function GoalDeleteConfirm({ goal, onConfirm, onCancel }: GoalDeleteConfirmProps) {
  return (
    <Modal title="Excluir esta meta?" role="alertdialog" size="sm" onClose={onCancel}>
      <div className={txStyles.confirm}>
        <div className={txStyles.confirmItem}>
          <b>{goal.title}</b>
          <span>{brlInt(goal.saved)} guardados</span>
        </div>
        <p className={txStyles.muted}>O cofrinho e o histórico de depósitos desta meta vão ser apagados.</p>
        <div className={txStyles.formActions}>
          <Button variant="ghost" onClick={onCancel} data-autofocus>
            Cancelar
          </Button>
          <Button variant="danger" onClick={onConfirm}>
            <LuTrash2 size={17} /> Excluir
          </Button>
        </div>
      </div>
    </Modal>
  );
}
