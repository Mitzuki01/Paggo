import { env } from '../config/env.js';

/**
 * Validação oficial de CPF na Receita Federal via API Consulta CPF do Serpro.
 *
 * Fluxo: OAuth2 client_credentials em /token (Basic = consumer key:secret em
 * base64, Bearer de 1h) → GET /consulta-cpf-df/v3/cpf/{cpf}/{nascimento}.
 * A v3 — única versão ativa desde out/2026 — exige CPF + data de nascimento
 * (DDMMAAAA) na URL, o que confere os dois dados de uma vez.
 *
 * Sem credenciais ou com a API fora, o cadastro segue com o dígito verificador
 * local — a demo nunca trava por causa de serviço externo (mesmo padrão do
 * Gemini, Firecrawl e Nvoip).
 */

const GATEWAY = 'https://gateway.apiserpro.serpro.gov.br';
const TOKEN_URL = `${GATEWAY}/token`;
const CONSULTA_CPF_URL = `${GATEWAY}/consulta-cpf-df/v3/cpf`;

/** Serpro ligado? Exige as 2 credenciais do contrato (Área do Cliente Serpro). */
export const serproConfigured = (): boolean =>
  Boolean(env.serproConsumerKey && env.serproConsumerSecret);

interface TokenCache {
  token: string;
  expiresAt: number;
}

let tokenCache: TokenCache | null = null;

async function getAccessToken(): Promise<string> {
  // Renova 60s antes de expirar para não cortar uma chamada no meio.
  if (tokenCache && tokenCache.expiresAt > Date.now() + 60_000) return tokenCache.token;

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${Buffer.from(`${env.serproConsumerKey}:${env.serproConsumerSecret}`).toString('base64')}`,
    },
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Serpro auth falhou (${res.status}): ${detail.slice(0, 200)}`);
  }
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) throw new Error('Serpro auth não retornou access_token.');

  tokenCache = {
    token: data.access_token,
    expiresAt: Date.now() + Math.max(60, data.expires_in ?? 3600) * 1000,
  };
  return tokenCache.token;
}

export type SerproCpfResult =
  /** CPF existe e a situação cadastral é regular. */
  | { status: 'ok' }
  /** Combinação CPF+nascimento não encontrada, ou situação irregular. */
  | { status: 'not_found' | 'irregular' }
  /** API fora/sem credenciais — quem chama decide o fallback. */
  | { status: 'unavailable' };

/** aaaa-mm-dd → ddmmaaaa (formato que a v3 exige na URL). */
const toSerproBirth = (iso: string) => `${iso.slice(8, 10)}${iso.slice(5, 7)}${iso.slice(0, 4)}`;

/**
 * Consulta o CPF na Receita. `birthDate` no formato ISO (aaaa-mm-dd).
 * Respostas 200 e 206 (parcial) contam como sucesso — 206 falta só um campo
 * opcional (ex.: data de inscrição), o CPF existe do mesmo jeito.
 */
export async function consultCpf(cpf: string, birthDate: string): Promise<SerproCpfResult> {
  if (!serproConfigured()) return { status: 'unavailable' };
  try {
    const token = await getAccessToken();
    const res = await fetch(`${CONSULTA_CPF_URL}/${cpf}/${toSerproBirth(birthDate)}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15000),
    });

    if (res.status === 404) return { status: 'not_found' };
    if (res.status === 401) {
      // Token pode ter sido revogado antes do cache — invalida para a próxima tentar de novo.
      tokenCache = null;
      return { status: 'unavailable' };
    }
    if (res.status !== 200 && res.status !== 206) return { status: 'unavailable' };

    const data = (await res.json()) as { situacao?: { codigo?: string } };
    return { status: data.situacao?.codigo === '0' ? 'ok' : 'irregular' };
  } catch {
    return { status: 'unavailable' };
  }
}

/** Apenas para testes: limpa o cache do Bearer de 1h. */
export function clearSerproTokenCache(): void {
  tokenCache = null;
}
