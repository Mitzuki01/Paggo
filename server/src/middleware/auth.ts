import type { NextFunction, Request, Response } from 'express';
import { verifySessionToken, type SessionTokenPayload } from '../utils/jwt.js';

export interface AuthenticatedRequest extends Request {
  auth?: SessionTokenPayload;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sessão ausente ou expirada. Faça login novamente.' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  try {
    req.auth = verifySessionToken(token);
  } catch {
    res.status(401).json({ error: 'Token inválido ou expirado.' });
    return;
  }

  // Conta demo é somente leitura: é compartilhada, então ninguém pode apagar os dados da apresentação.
  // Exceção: aporte/resgate do cofrinho — o gesto "encher o cofrinho" é parte do roteiro da demo,
  // e o seed é recriado a cada login, então o estado sempre volta ao original.
  const demoPiggyMove = req.method === 'POST' && /^\/piggy-banks\/[^/]+\/(deposit|withdraw)$/.test(req.path);
  if (req.auth.isDemo && !demoPiggyMove && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    res.status(403).json({ error: 'A conta de demonstração é somente leitura.', readOnly: true });
    return;
  }
  next();
}
