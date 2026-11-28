import { env } from '../config/env.js';

/**
 * Scraping via Firecrawl (REST, sem SDK): usado para dados de mercado e insights.
 * Sem FIRECRAWL_API_KEY, sem rede ou em caso de falha, cai para valores locais —
 * a demo nunca depende da API externa. Respostas ficam em cache por 30 min.
 */

export interface Quote {
  code: string;
  label: string;
  price: number;
  changePct: number;
}

const CACHE_TTL_MS = 30 * 60 * 1000;
const cache = new Map<string, { at: number; data: unknown }>();

function cached<T>(key: string): T | null {
  const hit = cache.get(key);
  return hit && Date.now() - hit.at < CACHE_TTL_MS ? (hit.data as T) : null;
}

/** Chama o endpoint de scrape do Firecrawl e devolve o markdown (ou null). */
export async function scrapeMarkdown(url: string): Promise<string | null> {
  if (!env.firecrawlApiKey) return null;
  try {
    const res = await fetch('https://api.firecrawl.dev/v1/scrape', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.firecrawlApiKey}` },
      body: JSON.stringify({ url, formats: ['markdown'] }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { success?: boolean; data?: { markdown?: string } };
    return data.success ? (data.data?.markdown ?? null) : null;
  } catch {
    return null;
  }
}

const QUOTES_URL = 'https://www.google.com/finance/quote/USD-BRL';
const QUOTES_CACHE_KEY = 'market-quotes';

/** Extrai preço e variação de um bloco "USD / BRL … 5.5591 … -1.64%" do markdown do Google Finance. */
function parseQuoteBlock(markdown: string, code: 'USD' | 'EUR' | 'GBP', label: string): Quote | null {
  const anchor = markdown.indexOf(`${code} / BRL`);
  if (anchor < 0) return null;
  const block = markdown.slice(anchor, anchor + 400);
  const price = block.match(/\n(\d+\.\d{2,4})\n/);
  const change = block.match(/([+-]?\d+\.\d+)%/);
  if (!price) return null;
  return { code, label, price: Number(price[1]), changePct: change ? Number(change[1]) : 0 };
}

/** Valores de referência para quando o scraping não está disponível. */
export function localQuotes(): Quote[] {
  return [
    { code: 'USD', label: 'Dólar', price: 5.56, changePct: -0.4 },
    { code: 'EUR', label: 'Euro', price: 6.09, changePct: -0.3 },
    { code: 'GBP', label: 'Libra', price: 7.28, changePct: -0.5 },
  ];
}

export async function getCurrencyQuotes(): Promise<{ quotes: Quote[]; source: 'firecrawl' | 'local'; updatedAt: string }> {
  const hit = cached<{ quotes: Quote[]; source: 'firecrawl' | 'local'; updatedAt: string }>(QUOTES_CACHE_KEY);
  if (hit) return hit;

  const markdown = await scrapeMarkdown(QUOTES_URL);
  const parsed = markdown
    ? [
        parseQuoteBlock(markdown, 'USD', 'Dólar'),
        parseQuoteBlock(markdown, 'EUR', 'Euro'),
        parseQuoteBlock(markdown, 'GBP', 'Libra'),
      ].filter((q): q is Quote => q !== null)
    : [];

  const result = parsed.length
    ? { quotes: parsed, source: 'firecrawl' as const, updatedAt: new Date().toISOString() }
    : { quotes: localQuotes(), source: 'local' as const, updatedAt: new Date().toISOString() };
  cache.set(QUOTES_CACHE_KEY, { at: Date.now(), data: result });
  return result;
}

/** Apenas para testes: limpa o cache de 30min. */
export function clearFirecrawlCache(): void {
  cache.clear();
}
