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

/* ---------- Preços de assinaturas ---------- */

export interface SubscriptionPlan {
  name: string;
  price: number;
}

export interface ServicePricing {
  service: string;
  label: string;
  plans: SubscriptionPlan[];
  source: 'firecrawl' | 'local';
  pageUrl: string;
}

interface ServiceSource {
  service: string;
  label: string;
  url: string;
  /** Planos esperados: nome de exibição + palavras que o identificam na página. */
  plans: { name: string; keywords: string[] }[];
}

const SUBSCRIPTION_SOURCES: ServiceSource[] = [
  {
    service: 'spotify',
    label: 'Spotify',
    url: 'https://www.spotify.com/br-pt/premium/',
    plans: [
      { name: 'Universitário', keywords: ['universit'] },
      { name: 'Individual', keywords: ['individual'] },
      { name: 'Duo', keywords: ['duo'] },
      { name: 'Família', keywords: ['família', 'familia', 'family'] },
    ],
  },
  {
    service: 'netflix',
    label: 'Netflix',
    url: 'https://help.netflix.com/pt/node/24926',
    plans: [
      { name: 'Padrão com anúncios', keywords: ['anúncio', 'anuncio'] },
      { name: 'Padrão', keywords: ['padrão', 'padrao', 'standard'] },
      { name: 'Premium', keywords: ['premium'] },
    ],
  },
  {
    service: 'prime',
    label: 'Amazon Prime',
    url: 'https://www.amazon.com.br/amazonprime',
    plans: [{ name: 'Mensal', keywords: ['mensal', 'mês'] }],
  },
];

/** Procura "R$ 21,90" ou "R$21.90" num raio curto após uma palavra-chave do plano. */
function findPlanPrice(markdown: string, keywords: string[]): number | null {
  const lower = markdown.toLowerCase();
  for (const kw of keywords) {
    let from = 0;
    for (;;) {
      const at = lower.indexOf(kw, from);
      if (at < 0) break;
      const near = markdown.slice(at, at + 200);
      const m = near.match(/R\$\s?(\d{1,3})[.,](\d{2})/);
      if (m) {
        const price = Number(`${m[1]}.${m[2]}`);
        if (price > 0 && price < 500) return price;
      }
      from = at + kw.length;
    }
  }
  return null;
}

/** Tabela local de referência (preços praticados em nov/2026 — ajuste se necessário). */
function localServicePricing(src: ServiceSource): ServicePricing {
  const local: Record<string, Record<string, number>> = {
    spotify: { Universitário: 11.9, Individual: 21.9, Duo: 27.9, Família: 34.9 },
    netflix: { 'Padrão com anúncios': 20.9, Padrão: 44.9, Premium: 59.9 },
    prime: { Mensal: 19.9 },
  };
  const table = local[src.service] ?? {};
  return {
    service: src.service,
    label: src.label,
    plans: src.plans.filter((p) => table[p.name] != null).map((p) => ({ name: p.name, price: table[p.name] })),
    source: 'local',
    pageUrl: src.url,
  };
}

const SUBSCRIPTIONS_CACHE_KEY = 'market-subscriptions';

/** Preços atuais das assinaturas conhecidas: scrape das páginas oficiais, fallback local por serviço. */
export async function getSubscriptionPrices(): Promise<{ services: ServicePricing[]; updatedAt: string }> {
  const hit = cached<{ services: ServicePricing[]; updatedAt: string }>(SUBSCRIPTIONS_CACHE_KEY);
  if (hit) return hit;

  const services = await Promise.all(
    SUBSCRIPTION_SOURCES.map(async (src): Promise<ServicePricing> => {
      const markdown = await scrapeMarkdown(src.url);
      if (!markdown) return localServicePricing(src);
      const plans = src.plans
        .map((p) => ({ name: p.name, price: findPlanPrice(markdown, p.keywords) }))
        .filter((p): p is SubscriptionPlan => p.price !== null);
      if (!plans.length) return localServicePricing(src);
      return { service: src.service, label: src.label, plans, source: 'firecrawl', pageUrl: src.url };
    }),
  );

  const result = { services, updatedAt: new Date().toISOString() };
  cache.set(SUBSCRIPTIONS_CACHE_KEY, { at: Date.now(), data: result });
  return result;
}
