import type { NextFunction, Request, Response } from 'express';

/**
 * Sessão do app web em cookie httpOnly: o JavaScript da página (e quem abre o DevTools) não consegue ler o token.
 *
 * Como funciona, sem mexer em cada rota de login:
 * - O app web manda o cabeçalho `X-Paggo-Client: web` em toda chamada.
 * - Quando uma resposta de /api/auth traz `token` (cadastro, login, demo, Google…), este middleware
 *   guarda o JWT no cookie e troca o `token` do corpo por um "marcador" sem assinatura
 *   (`cabeçalho.payload.`). O app só usa o marcador para saber se há sessão e ler isDemo/exp;
 *   ele não serve como credencial, porque o servidor exige a assinatura.
 * - Clientes sem o cabeçalho (testes, scripts, apps futuros) continuam recebendo o token no corpo
 *   e usando `Authorization: Bearer`, como antes.
 */

export const SESSION_COOKIE = 'paggo_session';
export const WEB_CLIENT_HEADER = 'x-paggo-client';
const SEVEN_DAYS_MS = 7 * 24 * 3600 * 1000;

export const isWebClient = (req: Request) => req.headers[WEB_CLIENT_HEADER] === 'web';

/** HTTPS direto ou atrás do proxy do Render/Vercel (que avisa pelo X-Forwarded-Proto). */
const isHttps = (req: Request) => req.secure || String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim() === 'https';

/**
 * No ar, front (Vercel) e API (Render) ficam em sites diferentes: o cookie precisa de SameSite=None + Secure.
 * Decide pelo HTTPS do pedido, não pelo NODE_ENV, para funcionar mesmo se o deploy não marcar "production".
 * Em casa (http://localhost) fica SameSite=Lax, que o navegador aceita sem HTTPS.
 */
const cookieOptions = (req: Request) =>
  isHttps(req)
    ? ({ httpOnly: true, secure: true, sameSite: 'none', path: '/api' } as const)
    : ({ httpOnly: true, secure: false, sameSite: 'lax', path: '/api' } as const);

export function setSessionCookie(req: Request, res: Response, token: string): void {
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions(req), maxAge: SEVEN_DAYS_MS });
}

export function clearSessionCookie(req: Request, res: Response): void {
  res.clearCookie(SESSION_COOKIE, cookieOptions(req));
}

/** Lê o cookie da sessão do cabeçalho Cookie (sem depender do pacote cookie-parser). */
export function readSessionCookie(req: Request): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === SESSION_COOKIE) {
      const value = rest.join('=');
      try {
        return value ? decodeURIComponent(value) : null;
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** JWT → "cabeçalho.payload." (sem a assinatura). */
export const unsignedMarker = (token: string) => `${token.split('.').slice(0, 2).join('.')}.`;

/** Middleware de /api/auth: move o `token` das respostas para o cookie quando quem chama é o app web. */
export function sessionCookieForWeb(req: Request, res: Response, next: NextFunction): void {
  if (!isWebClient(req)) {
    next();
    return;
  }
  const json = res.json.bind(res);
  res.json = (body?: unknown) => {
    if (res.statusCode < 400 && body && typeof body === 'object' && typeof (body as { token?: unknown }).token === 'string') {
      const token = (body as { token: string }).token;
      // Só JWT de sessão (3 partes); outros tickets da resposta não passam por aqui
      if (token.split('.').length === 3) {
        setSessionCookie(req, res, token);
        return json({ ...(body as object), token: unsignedMarker(token) });
      }
    }
    return json(body);
  };
  next();
}
