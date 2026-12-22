import { motion } from 'motion/react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { LuCrown, LuWallet } from 'react-icons/lu';
import { PREMIUM_PRICE, type PlanId } from '../../../data/plans';
import { useMonthFinance } from '../../../context/FinanceContext';
import { brl, pct, signedBrl } from '../../../utils/format';
import { Pill } from '../../../components/finance/Pill';
import { BalanceDelta } from '../../../components/finance/MonthCards';
import { fade } from '../../../components/animations/fade';
import styles from '../Dashboard.module.css';

/** Cartão roxo do Início: saldo do mês, comparação com o mês anterior e o gráfico de evolução. */
export function BalanceCard({ summary, plan }: { summary: ReturnType<typeof useMonthFinance>; plan: PlanId }) {
  const { balance: currentBalance, savingsRate, series } = summary;
  // Evolução do saldo nos últimos meses, terminando no mês escolhido no topo
  const chartData = series.map((m) => ({ mes: m.label, saldo: m.saldo }));
  return (
    <motion.article {...fade(1)} className={styles.balance}>
      <span className={styles.balanceLabel}>
        <LuWallet size={17} /> Saldo do mês
      </span>
      <strong className={styles.balanceValue}>{signedBrl(currentBalance)}</strong>
      <div className={styles.chips}>
        <BalanceDelta summary={summary} />
        <Pill tone="hero">Sobrou {pct(savingsRate)} da renda</Pill>
        {plan === 'free' && (
          <Pill tone="hero" title={`No Premium (${PREMIUM_PRICE}/mês) o gráfico mostra os últimos 12 meses`}>
            <LuCrown size={13} aria-hidden="true" /> Ano todo no Premium
          </Pill>
        )}
      </div>
      <div className={styles.balanceChart}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 10, right: 8, left: 8, bottom: 0 }}>
            <defs>
              <linearGradient id="paggoBalance" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#fff" stopOpacity={0.35} />
                <stop offset="100%" stopColor="#fff" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis
              dataKey="mes"
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'rgba(255,255,255,0.75)', fontSize: 12 }}
              // 12 meses no celular não cabem: o Recharts esconde alguns rótulos para não encavalar
              interval={chartData.length > 6 ? 'preserveStartEnd' : 0}
              minTickGap={12}
              padding={{ left: 14, right: 14 }}
            />
            <Tooltip
              cursor={{ stroke: 'rgba(255,255,255,0.5)', strokeDasharray: '4 4' }}
              formatter={(v) => [brl(Number(v)), 'Saldo']}
              contentStyle={{ borderRadius: 12, border: 'none', background: '#17122b', color: '#fff', fontSize: 13 }}
              labelStyle={{ color: '#c4b5fd', fontWeight: 700 }}
              itemStyle={{ color: '#fff' }}
            />
            <Area type="monotone" dataKey="saldo" stroke="#fff" strokeWidth={3} fill="url(#paggoBalance)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </motion.article>
  );
}
