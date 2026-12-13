import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  LuArrowDownRight,
  LuArrowUpRight,
  LuBadgePercent,
  LuCircleCheck,
  LuLightbulb,
  LuTag,
} from 'react-icons/lu';
import { useAuth } from '../../context/AuthContext';
import { useFinance, useMonthFinance } from '../../context/FinanceContext';
import { useTransactions } from '../../context/TransactionsContext';
import { useFontStep } from '../../hooks/useFontStep';
import { apiRequest, readAuthToken } from '../../services/apiClient';
import { EXPENSE_CATEGORIES } from '../../data/transactionCategories';
import { CHART_MONTHS, userPlan } from '../../data/plans';
import { fade } from '../../components/animations/fade';
import { brl, brlInt } from '../../utils/format';
import { SAVINGS_TARGET } from '../../data/financeSummary';
import { LeftoverChart } from './components/LeftoverChart';
import { MonthCompare } from './components/MonthCompare';
import { TopSpending } from './components/TopSpending';
import styles from './Insights.module.css';

interface Props {
  month: string;
}

type NewsItem = { kind: 'noticia' | 'dica'; title: string; url?: string };

/** Dicas mostradas quando não há internet ou a API de notícias não responde. */
const LOCAL_TIPS: NewsItem[] = [
  { kind: 'dica', title: 'Guarde um pouco logo que o salário cair. O que sobra no fim do mês costuma ser menos.' },
  { kind: 'dica', title: 'Revise suas assinaturas: cancele o que você não usou no último mês.' },
  { kind: 'dica', title: 'Antes de uma compra grande, espere um dia. Se ainda fizer sentido amanhã, compre.' },
];

const fadeIn = (i: number) => fade(i, 0.3);

/**
 * Aba "Insights", versão simples: o resumo do mês em uma frase com o gráfico de quanto sobrou,
 * o que merece atenção (limites e assinaturas), a comparação com o mês anterior, onde mais gastou,
 * a semana comparada com a anterior e três dicas.
 */
export function InsightsPage({ month }: Props) {
  const { subscriptions } = useFinance();
  const { transactions } = useTransactions();
  const { user } = useAuth();
  // Gráfico de quanto sobrou: até 6 meses (o plano grátis vê 3, como no Dashboard)
  const summary = useMonthFinance(month, Math.min(6, CHART_MONTHS[userPlan(user)]));
  const font = useFontStep();
  const monthName = summary.keys.name;

  // Resumo semanal: últimos 7 dias vs. os 7 anteriores (pelas datas das transações)
  const week = useMemo(() => {
    const day = 24 * 3600 * 1000;
    // Ancora na transação mais recente (derivada dos dados, sem relógio — puro no render)
    const now = transactions.reduce((m, t) => Math.max(m, new Date(`${t.date}T12:00:00`).getTime()), 0) || 1;
    const last7 = now - 7 * day;
    const prev7 = now - 14 * day;
    const sum = (from: number, to: number) =>
      transactions
        .filter((t) => t.kind === 'despesa' && new Date(`${t.date}T12:00:00`).getTime() > from && new Date(`${t.date}T12:00:00`).getTime() <= to)
        .reduce((s, t) => s + t.amount, 0);
    return { out7: sum(last7, now), outPrev: sum(prev7, last7) };
  }, [transactions]);

  const [subPrices, setSubPrices] = useState<Record<string, Record<string, number>>>({});
  const [news, setNews] = useState<{ items: NewsItem[]; source: string } | null>(null);

  useEffect(() => {
    let active = true;
    if (!readAuthToken()) {
      Promise.resolve().then(() => active && setNews({ items: LOCAL_TIPS, source: 'local' }));
      return () => {
        active = false;
      };
    }
    apiRequest<{ services: { service: string; plans: { name: string; price: number }[] }[] }>('/market/subscriptions')
      .then((res) => {
        if (!active) return;
        const map: Record<string, Record<string, number>> = {};
        for (const s of res.services) map[s.service] = Object.fromEntries(s.plans.map((p) => [p.name, p.price]));
        setSubPrices(map);
      })
      .catch(() => {});
    apiRequest<{ items: NewsItem[]; source: string }>('/market/news')
      .then((res) => {
        if (active) setNews(res.items.length ? res : { items: LOCAL_TIPS, source: 'local' });
      })
      .catch(() => {
        if (active) setNews({ items: LOCAL_TIPS, source: 'local' });
      });
    return () => {
      active = false;
    };
  }, []);

  // Limites do mês: estourou (>100%) ou quase lá (>=80%), do mais grave para o menos grave
  const alerts = summary.categoryBudgets
    .filter((b) => b.limit > 0 && b.spent >= b.limit * 0.8)
    .map((b) => ({ ...b, ratio: b.spent / b.limit }))
    .sort((a, b) => b.ratio - a.ratio);

  // Assinaturas pagas acima do menor preço oficial do mesmo serviço
  const overpricedSubs = subscriptions
    .map((s) => {
      const official = Object.values(subPrices[s.service] ?? {});
      const cheapest = official.length ? Math.min(...official) : null;
      return cheapest !== null && s.price > cheapest ? { sub: s, cheapest } : null;
    })
    .filter((x): x is { sub: (typeof subscriptions)[0]; cheapest: number } => x !== null);

  const positive = summary.balance >= 0;
  const savedPct = Math.round(summary.savingsRate * 100);
  const lessThanBefore = week.out7 <= week.outPrev;
  const weekDiff = Math.abs(week.out7 - week.outPrev);
  const tips = (news?.items ?? []).slice(0, 3);
  const nothingToWorry = alerts.length === 0 && overpricedSubs.length === 0;

  return (
    <main className={styles.page} style={{ fontSize: `${font.fontSizePx}px` }}>
      <motion.header {...fadeIn(0)} className={styles.head}>
        <h1 className={styles.title}>Seu mês em resumo</h1>
        <p className={styles.subtitle}>O que o Paggo percebeu sobre o seu dinheiro em {monthName}.</p>
      </motion.header>

      {/* ---------- Resumo do mês ---------- */}
      <motion.section {...fadeIn(1)} className={styles.hero} aria-label="Resumo do mês">
        <div className={styles.heroMain}>
          <p className={styles.heroLabel}>{positive ? `Sobrou em ${monthName}` : `Faltou em ${monthName}`}</p>
          <p className={styles.heroValue}>{brl(Math.abs(summary.balance))}</p>
          <div className={styles.heroRow}>
            <div>
              <span>Entrou</span>
              <b>{brl(summary.totalIn)}</b>
            </div>
            <div>
              <span>Saiu</span>
              <b>{brl(summary.totalOut)}</b>
            </div>
          </div>
          <p className={styles.heroTip}>
            {!positive
              ? 'Você gastou mais do que recebeu. Veja abaixo onde dá para segurar.'
              : savedPct >= SAVINGS_TARGET * 100
                ? `Muito bem! Você guardou ${savedPct}% do que entrou.`
                : savedPct > 0
                  ? `Você guardou ${savedPct}% do que entrou. A meta é chegar a ${Math.round(SAVINGS_TARGET * 100)}%.`
                  : 'Tente guardar um pouco no próximo mês, mesmo que pouco.'}
          </p>
        </div>
        <LeftoverChart series={summary.series} />
      </motion.section>

      {/* ---------- O que merece atenção ---------- */}
      <motion.section {...fadeIn(2)} aria-labelledby="ins-attention">
        <h2 id="ins-attention" className={styles.sectionTitle}>
          O que merece atenção
        </h2>

        {nothingToWorry ? (
          <div className={`${styles.card} ${styles.calm}`}>
            <span className={`${styles.badge} ${styles.badgeOk}`} aria-hidden="true">
              <LuCircleCheck size={26} />
            </span>
            <p>
              <b>Tudo tranquilo!</b> Nenhum gasto passou do limite e suas assinaturas estão no preço certo.
            </p>
          </div>
        ) : (
          <div className={styles.alerts}>
            {alerts.map((b) => {
              const cat = EXPENSE_CATEGORIES.find((c) => c.id === b.id);
              const Icon = cat?.icon ?? LuTag;
              const over = b.spent > b.limit;
              const pct = Math.round(b.ratio * 100);
              return (
                <article key={b.id} className={`${styles.card} ${styles.alert} ${over ? styles.alertBad : styles.alertWarn}`}>
                  <span className={styles.badge} style={{ '--cat': cat?.color ?? '#7c3aed' } as React.CSSProperties} aria-hidden="true">
                    <Icon size={22} />
                  </span>
                  <div className={styles.alertBody}>
                    <h3>{b.name}</h3>
                    <p>
                      {over ? (
                        <>
                          <span aria-hidden="true">! </span>Passou do limite em <b>{brl(b.spent - b.limit)}</b>
                        </>
                      ) : (
                        <>
                          Já usou <b>{pct}%</b>. Sobram {brl(Math.max(0, b.limit - b.spent))}
                        </>
                      )}
                    </p>
                    <div className={styles.meter} aria-hidden="true">
                      <span style={{ width: `${Math.min(100, pct)}%` }} />
                    </div>
                    <small>
                      {brlInt(b.spent)} de {brlInt(b.limit)}
                    </small>
                  </div>
                </article>
              );
            })}
            {overpricedSubs.map(({ sub, cheapest }) => (
              <article key={sub.id} className={`${styles.card} ${styles.alert} ${styles.alertWarn}`}>
                <span className={styles.badge} aria-hidden="true">
                  <LuBadgePercent size={22} />
                </span>
                <div className={styles.alertBody}>
                  <h3>{sub.name}</h3>
                  <p>
                    Você paga {brl(sub.price)}. Existe plano por {brl(cheapest)}: economia de <b>{brl(sub.price - cheapest)} por mês</b>.
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
      </motion.section>

      {/* ---------- Comparação com o mês anterior e onde mais gastou ---------- */}
      <motion.div {...fadeIn(3)} className={styles.duo}>
        <MonthCompare
          prevName={summary.keys.prevName}
          monthName={monthName}
          prevIn={summary.prevIn}
          prevOut={summary.prevOut}
          totalIn={summary.totalIn}
          totalOut={summary.totalOut}
          hint={summary.vsPrevHint}
        />
        <TopSpending byCategory={summary.byCategory} />
      </motion.div>

      {/* ---------- Semana ---------- */}
      {week.outPrev > 0 && (
        <motion.section {...fadeIn(4)} className={`${styles.card} ${styles.week}`} aria-labelledby="ins-week">
          <span className={`${styles.badge} ${lessThanBefore ? styles.badgeOk : styles.badgeWarn}`} aria-hidden="true">
            {lessThanBefore ? <LuArrowDownRight size={26} /> : <LuArrowUpRight size={26} />}
          </span>
          <div>
            <h2 id="ins-week" className={styles.weekTitle}>
              Nos últimos 7 dias você gastou {brl(week.out7)}
            </h2>
            <p className={styles.muted}>
              {lessThanBefore ? (
                <>
                  <b className={styles.okText}>{brl(weekDiff)} a menos</b> que na semana anterior. Continue assim!
                </>
              ) : (
                <>
                  <b className={styles.warnText}>{brl(weekDiff)} a mais</b> que na semana anterior.
                </>
              )}
            </p>
          </div>
        </motion.section>
      )}

      {/* ---------- Dicas ---------- */}
      <motion.section {...fadeIn(5)} aria-labelledby="ins-tips">
        <h2 id="ins-tips" className={styles.sectionTitle}>
          {news && news.source !== 'local' ? 'Notícias de economia' : 'Dicas para economizar'}
        </h2>
        {news === null ? (
          <div className={styles.skeleton} aria-busy="true" aria-label="Carregando dicas">
            <i />
            <i />
            <i />
          </div>
        ) : (
          <ul className={styles.tips}>
            {tips.map((item, i) => (
              <li key={i} className={styles.card}>
                <span className={`${styles.badge} ${styles.badgeTip}`} aria-hidden="true">
                  <LuLightbulb size={22} />
                </span>
                <p>
                  {item.title}
                  {item.url && (
                    <>
                      {' '}
                      <a href={item.url} target="_blank" rel="noopener noreferrer">
                        Ler mais
                      </a>
                    </>
                  )}
                </p>
              </li>
            ))}
          </ul>
        )}
      </motion.section>

      <div className={styles.a11y} role="group" aria-label="Tamanho da letra">
        Tamanho da letra:
        <button type="button" onClick={() => font.changeFont(-1)} disabled={!font.canDecrease} aria-label="Diminuir letra">
          A−
        </button>
        <button type="button" onClick={() => font.changeFont(1)} disabled={!font.canIncrease} aria-label="Aumentar letra">
          A+
        </button>
      </div>
    </main>
  );
}
