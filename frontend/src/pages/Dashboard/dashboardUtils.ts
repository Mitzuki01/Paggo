import type { IconType } from 'react-icons';
import { LuLightbulb, LuReceipt } from 'react-icons/lu';
import { FaAmazon, FaQuestion } from 'react-icons/fa6';
import { PiStudentBold } from 'react-icons/pi';
import { IoWaterOutline } from 'react-icons/io5';
import { TbWorld } from 'react-icons/tb';
import { SiNetflix, SiSpotify } from 'react-icons/si';
import { ALL_CATEGORIES } from '../../data/transactionCategories';
import type { FixedBillItem } from '../../types/auth';
import styles from './Dashboard.module.css';

/** "Bom dia", "Boa tarde" ou "Boa noite", pela hora do aparelho. */
export function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Bom dia';
  if (h < 18) return 'Boa tarde';
  return 'Boa noite';
}

/** Ícone da categoria (o mesmo da tela de Transações). */
export const categoryIcon = (id: string): IconType => ALL_CATEGORIES.find((c) => c.id === id)?.icon ?? FaQuestion;

export function billIcon(title: string): { icon: IconType; color: string; tone: string } {
  const t = title.toLowerCase();
  if (t.includes('faculdade') || t.includes('estudo') || t.includes('escola')) return { icon: PiStudentBold, color: '#dc2626', tone: 'red' };
  if (t.includes('internet') || t.includes('fibra') || t.includes('wifi')) return { icon: TbWorld, color: '#2563eb', tone: 'blue' };
  if (t.includes('luz') || t.includes('energia') || t.includes('enel')) return { icon: LuLightbulb, color: '#eab308', tone: 'yellow' };
  if (t.includes('água') || t.includes('agua') || t.includes('saneamento')) return { icon: IoWaterOutline, color: '#14b8a6', tone: 'teal' };
  return { icon: LuReceipt, color: '#8b5cf6', tone: 'purple' };
}

export const SUB_ICONS: Record<string, { icon: IconType; color: string }> = {
  netflix: { icon: SiNetflix, color: '#e50914' },
  spotify: { icon: SiSpotify, color: '#1db954' },
  amazon: { icon: FaAmazon, color: '#ff9900' },
};

/** Selo do boleto calculado pelo dia de vencimento (o mesmo do GET /bills). */
export function billStatusText(bill: FixedBillItem) {
  const thisMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
  if (bill.paidMonth === thisMonth) return { days: 0, text: 'Pago ✓', cls: styles.textOk };
  const days = bill.dueDay - new Date().getDate();
  if (days < 0) return { days, text: `Vencido há ${-days} ${days === -1 ? 'dia' : 'dias'}`, cls: styles.textBad };
  if (days === 0) return { days, text: 'Vence hoje', cls: styles.textWarn };
  if (days <= 5) return { days, text: `Vence em ${days} ${days === 1 ? 'dia' : 'dias'}`, cls: styles.textWarn };
  return { days, text: `Vence dia ${String(bill.dueDay).padStart(2, '0')}`, cls: '' };
}

export const GOAL_COLORS = ['#7c3aed', '#22c55e', '#f59e0b', '#3b82f6', '#ec4899'];
