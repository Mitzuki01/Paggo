import { createHash } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { verifySessionToken, type SessionTokenPayload } from '../utils/jwt.js';

export interface AuthenticatedRequest extends Request {
  auth?: SessionTokenPayload;
  /** Bearer cru, guardado para POST /auth/logout poder revogá-lo. */
  rawToken?: string;
}

/**
 * Tokens revogados no logout (denylist em memória, por processo — mesmo
 * trade-off do rate limit; na escala, mover para Redis junto com ele).
 * Chave = sha256 do token; valor = instante de expiração, para limpar.
 */
const revokedTokens = new Map<string, number>();

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

export function revokeToken(token: string, expiresAtMs: number): void {
  revokedTokens.set(sha256(token), expiresAtMs);
  // Limpa expirados de passagem para o mapa não crescer sem fim.
  const now = Date.now();
  for (const [k, exp] of revokedTokens) if (exp <= now) revokedTokens.delete(k);
}

const isRevoked = (token: string) => {
  const exp = revokedTokens.get(sha256(token));
  return exp !== undefined && exp > Date.now();
};

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sessão ausente ou expirada. Faça login novamente.' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (isRevoked(token)) {
    res.status(401).json({ error: 'Sessão encerrada. Faça login novamente.' });
    return;
  }
  try {
    req.rawToken = token;
    req.auth = verifySessionToken(token);
  } catch {
    res.status(401).json({ error: 'Token inválido ou expirado.' });
    return;
  }

  // Conta demo é somente leitura: é compartilhada, então ninguém pode apagar os dados da apresentação.
  // Exceções do roteiro da demo (o seed é recriado a cada login, o estado sempre volta):
  // - aporte/resgate do cofrinho — o gesto "encher o cofrinho" é o passo 7;
  // - plano da IA e chat — passos 5 e 6 (não alteram dados financeiros, só a cota de uso).
  const demoAllowed =
    req.method === 'POST' &&
    (/^\/piggy-banks\/[^/]+\/(deposit|withdraw)$/.test(req.path) ||
      req.path === '/ai/plan' ||
      req.path === '/assistant/chat' ||
      // Logout não altera dados — a demo também precisa poder encerrar a sessão.
      req.path === '/auth/logout' ||
      req.path === '/logout');
  if (req.auth.isDemo && !demoAllowed && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    res.status(403).json({ error: 'A conta de demonstração é somente leitura.', readOnly: true });
    return;
  }
  next();
}
