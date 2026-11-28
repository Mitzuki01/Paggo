import { useEffect, useMemo, useState } from 'react';
import { LuTriangleAlert, LuNewspaper, LuBadgePercent, LuTrendingDown } from 'react-icons/lu';
import { useFinance, useMonthFinance } from '../../context/FinanceContext';
import { useTransactions } from '../../context/TransactionsContext';
import { apiRequest, readAuthToken } from '../../services/apiClient';
import { brl } from '../../utils/format';
import styles from './Insights.module.css';

interface Props {
  month: string;
}

/**
 * Aba "Insights": junta em um lugar só o que o app já sabe —
 * limites estourando ou quase, assinaturas acima do preço oficial e
 * manchetes de economia (ou dicas locais quando o scraping falha).
 */
export function InsightsPage({ month }: Props) {
  const { subscriptions } = useFinance();
  const { transactions } = useTransactions();
  const summary = useMonthFinance(month);

  // Resumo semanal: últimos 7 dias vs. os 7 anteriores (pelas datas das transações)
  const week = useMemo(() => {
    const day = 24 * 3600 * 1000;
    // Ancora na transação mais recente (derivada dos dados, sem relógio — puro no render)
    const now = transactions.reduce((m, t) => Math.max(m, new Date(`${t.date}T12:00:00`).getTime()), 0) || 1;
    const last7 = now - 7 * day;
    const prev7 = now - 14 * day;
    const sum = (from: number, to: number, kind: 'receita' | 'despesa') =>
      transactions
        .filter((t) => t.kind === kind && new Date(`${t.date}T12:00:00`).getTime() > from && new Date(`${t.date}T12:00:00`).getTime() <= to)
        .reduce((s, t) => s + t.amount, 0);
    return {
      out7: sum(last7, now, 'despesa'),
      outPrev: sum(prev7, last7, 'despesa'),
      in7: sum(last7, now, 'receita'),
    };
  }, [transactions]);

  const [subPrices, setSubPrices] = useState<Record<string, Record<string, number>>>({});
  const [news, setNews] = useState<{ items: { kind: 'noticia' | 'dica'; title: string; url?: string }[]; source: string }>({
    items: [],
    source: 'local',
  });

  useEffect(() => {
    if (!readAuthToken()) return;
    let active = true;
    apiRequest<{ services: { service: string; plans: { name: string; price: number }[] }[] }>('/market/subscriptions')
      .then((res) => {
        if (!active) return;
        const map: Record<string, Record<string, number>> = {};
        for (const s of res.services) map[s.service] = Object.fromEntries(s.plans.map((p) => [p.name, p.price]));
        setSubPrices(map);
      })
      .catch(() => {});
    apiRequest<{ items: { kind: 'noticia' | 'dica'; title: string; url?: string }[]; source: string }>('/market/news')
      .then((res) => {
        if (active) setNews(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Limites do mês: estourou (>100%), quase lá (>=80%) ou tranquilo
  const budgets = summary.categoryBudgets.filter((b) => b.limit > 0);
  const over = budgets.filter((b) => b.spent > b.limit);
  const near = budgets.filter((b) => b.spent <= b.limit && b.spent >= b.limit * 0.8);

  // Assinaturas pagas acima do menor preço oficial do mesmo serviço
  const overpricedSubs = subscriptions
    .map((s) => {
      const official = Object.values(subPrices[s.service] ?? {});
      const cheapest = official.length ? Math.min(...official) : null;
      return cheapest !== null && s.price > cheapest ? { sub: s, cheapest } : null;
    })
    .filter((x): x is { sub: (typeof subscriptions)[0]; cheapest: number } => x !== null);

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>Insights do mês</h1>

      <section className={styles.section} aria-labelledby="insights-limits">
        <h2 id="insights-limits">
          <LuTriangleAlert aria-hidden /> Limites e alertas
        </h2>
        {over.length === 0 && near.length === 0 ? (
          <p className={styles.calm}>Tudo tranquilo: nenhuma categoria passou de 80% do limite.</p>
        ) : (
          <ul className={styles.list}>
            {over.map((b) => (
              <li key={b.id} className={styles.bad}>
                <b>{b.name}</b> estourou o limite: {brl(b.spent)} de {brl(b.limit)}.
              </li>
            ))}
            {near.map((b) => (
              <li key={b.id} className={styles.warn}>
                <b>{b.name}</b> já usou {Math.round((b.spent / b.limit) * 100)}% do limite ({brl(b.spent)} de {brl(b.limit)}).
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={styles.section} aria-labelledby="insights-subs">
        <h2 id="insights-subs">
          <LuBadgePercent aria-hidden /> Assinaturas vs. preço oficial
        </h2>
        {overpricedSubs.length === 0 ? (
          <p className={styles.calm}>Suas assinaturas estão no preço oficial ou abaixo dele.</p>
        ) : (
          <ul className={styles.list}>
            {overpricedSubs.map(({ sub, cheapest }) => (
              <li key={sub.id} className={styles.warn}>
                <b>{sub.name}</b>: você paga {brl(sub.price)}, mas o plano oficial sai por {brl(cheapest)} — potencial de
                economia de {brl(sub.price - cheapest)}/mês.
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={styles.section} aria-labelledby="insights-balance">
        <h2 id="insights-balance">
          <LuTrendingDown aria-hidden /> Resumo rápido
        </h2>
        <p className={styles.calm}>
          Entraram {brl(summary.totalIn)} e saíram {brl(summary.totalOut)} este mês — saldo de {brl(summary.balance)}
          {summary.savingsRate > 0 ? `, guardando ${Math.round(summary.savingsRate * 100)}% do que entra` : ''}.
        </p>
        <p className={styles.calm} style={{ marginTop: 8 }}>
          Últimos 7 dias: {brl(week.out7)} gastos ({brl(week.in7)} recebidos)
          {week.outPrev > 0
            ? ` — ${week.out7 <= week.outPrev ? 'menos' : 'mais'} que os ${brl(week.outPrev)} da semana anterior`
            : ''}
          .
        </p>
      </section>

      <section className={styles.section} aria-labelledby="insights-news">
        <h2 id="insights-news">
          <LuNewspaper aria-hidden /> {news.source === 'local' ? 'Dicas de economia' : 'Economia agora'}
        </h2>
        {news.items.length === 0 ? (
          <div className={styles.skeleton} aria-busy="true" aria-label="Carregando notícias">
            <i /><i /><i />
          </div>
        ) : null}
        <ul className={styles.list}>
          {news.items.map((item, i) => (
            <li key={i} className={styles.newsItem}>
              {item.url ? (
                <a href={item.url} target="_blank" rel="noopener noreferrer">
                  {item.title}
                </a>
              ) : (
                item.title
              )}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
