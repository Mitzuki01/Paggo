import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { LuLightbulb } from 'react-icons/lu';
import { TbWorld } from 'react-icons/tb';
import { apiRequest, readAuthToken } from '../../../services/apiClient';
import { brl } from '../../../utils/format';
import { fade } from '../../../components/animations/fade';
import styles from '../Dashboard.module.css';

type Quote = { code: string; label: string; price: number; changePct: number };
type NewsItem = { kind: 'noticia' | 'dica'; title: string; url?: string };

/**
 * "Mercado hoje": cotações via Firecrawl (cache de 30 min no servidor) e uma notícia ou dica.
 * Se o servidor não responder, o cartão mostra uma dica fixa em vez de ficar vazio.
 */
export function MarketCard() {
  const [quotes, setQuotes] = useState<Quote[]>([]);
  // Manchetes de economia (Firecrawl) ou dicas locais quando o scraping falha
  const [news, setNews] = useState<{ items: NewsItem[]; source: string }>({ items: [], source: 'local' });
  useEffect(() => {
    if (!readAuthToken()) return;
    let active = true;
    apiRequest<{ quotes: Quote[] }>('/market/quotes')
      .then((res) => {
        if (active) setQuotes(res.quotes);
      })
      .catch(() => {});
    apiRequest<{ items: NewsItem[]; source: string }>('/market/news')
      .then((res) => {
        if (active) setNews(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  // A 1ª notícia/dica do servidor ou uma dica fixa (sem internet o cartão não fica vazio)
  const tip: NewsItem = news.items[0] ?? {
    kind: 'dica',
    title: 'Revise as assinaturas a cada 3 meses: os preços sobem sem aviso.',
  };
  return (
    <motion.article {...fade(9)} className={`${styles.card} ${styles.listCard} ${styles.marketCard}`}>
      <header className={styles.cardHead}>
        <h3>
          <TbWorld size={16} aria-hidden="true" /> Mercado hoje
        </h3>
      </header>
      {quotes.length > 0 ? (
        <ul className={styles.quoteList}>
          {quotes.slice(0, 3).map((q) => (
            <li key={q.code}>
              <span>{q.label}</span>
              <b>{brl(q.price, 2)}</b>
              <small className={q.changePct >= 0 ? styles.textOk : styles.textWarn}>
                {q.changePct >= 0 ? '▲' : '▼'} {Math.abs(q.changePct).toFixed(1)}%
              </small>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.empty}>Cotações indisponíveis agora.</p>
      )}
      <div className={styles.tipBox}>
        <LuLightbulb size={16} aria-hidden="true" />
        <span>
          <b>{tip.kind === 'noticia' ? 'NOTÍCIA' : 'DICA'}</b>
          {tip.url ? (
            <a href={tip.url} target="_blank" rel="noreferrer">
              {tip.title}
            </a>
          ) : (
            tip.title
          )}
        </span>
      </div>
    </motion.article>
  );
}
