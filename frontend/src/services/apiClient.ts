import { STORAGE_KEYS, readText, removeItem, writeText } from './storage';
import { getLang, tr } from '../i18n';
import { systemMsg } from '../i18n/messages/system';

const rawBaseUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
export const API_BASE_URL = rawBaseUrl ? rawBaseUrl.replace(/\/+$/, '') : '/api';

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export class ApiUnavailableError extends Error {
  constructor(message = tr(systemMsg.serverDown)) {
    super(message);
    this.name = 'ApiUnavailableError';
  }
}

/**
 * Sessão: o token de verdade fica num cookie httpOnly que o servidor grava (o JavaScript e o DevTools
 * não conseguem ler). No navegador fica só um "marcador" sem assinatura ("cabeçalho.payload."), que
 * diz se há sessão e se é a conta demo, mas não serve para entrar na conta de ninguém.
 */
const unsignedMarker = (token: string) => `${token.split('.').slice(0, 2).join('.')}.`;
const hasSignature = (token: string) => (token.split('.')[2] ?? '').length > 0;

// Versões antigas guardavam o token completo aqui: apaga (a pessoa entra de novo uma vez)
try {
  const old = readText(STORAGE_KEYS.authToken);
  if (old && hasSignature(old)) {
    removeItem(STORAGE_KEYS.authToken);
    // Sem isso o app abriria com a pessoa "logada" só no navegador, sem falar com o servidor
    removeItem(STORAGE_KEYS.activeUser);
  }
} catch {
  /* sem localStorage: nada a limpar */
}

/** Marcador da sessão (não é credencial). `null` = ninguém logado neste navegador. */
export const readAuthToken = (): string | null => readText(STORAGE_KEYS.authToken);

/** Decodifica o payload do JWT local (sem verificar assinatura — só leitura de UI). */
export function readTokenClaims(): { isDemo?: boolean; exp?: number; sub?: string } | null {
  const token = readAuthToken();
  if (!token) return null;
  try {
    return JSON.parse(atob(token.split('.')[1])) as { isDemo?: boolean; exp?: number; sub?: string };
  } catch {
    return null;
  }
}

/** Sessão da conta de demonstração (somente leitura no servidor). */
export const isDemoSession = (): boolean => readTokenClaims()?.isDemo === true;

/** Guarda só o marcador, mesmo se receber um token completo (nunca a assinatura). */
export function writeAuthToken(token: string | null): void {
  if (token) writeText(STORAGE_KEYS.authToken, unsignedMarker(token));
  else removeItem(STORAGE_KEYS.authToken);
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean } = {},
): Promise<T> {
  // skipAuth ficou só por compatibilidade: o login também precisa de credentials "include",
  // senão o navegador ignora o cookie que o servidor grava na resposta.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { skipAuth, headers, ...rest } = options;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
      ...rest,
      // Manda e recebe o cookie da sessão (também quando a API está em outro endereço, como no deploy)
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        // Diz ao servidor que é o app web: ele responde com cookie e aceita mudanças vindas do cookie
        'X-Paggo-Client': 'web',
        // Idioma escolhido no app (#17): a API pode responder as mensagens nele
        'Accept-Language': getLang() === 'en' ? 'en' : 'pt-BR',
        ...headers,
      },
    });
  } catch {
    throw new ApiUnavailableError();
  }

  // Proxy Vite retorna 502/503/504 quando o backend Node.js não está rodando localmente
  if (response.status >= 502 && response.status <= 504) {
    throw new ApiUnavailableError();
  }

  const contentType = response.headers.get('content-type') ?? '';
  const data = contentType.includes('application/json') ? ((await response.json()) as Record<string, unknown>) : null;

  if (!response.ok) {
    const message =
      (data && typeof data.error === 'string' && data.error) ||
      tr(systemMsg.requestError, { status: response.status });
    throw new ApiError(response.status, message);
  }

  return data as T;
}
