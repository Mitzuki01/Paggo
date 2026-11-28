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
  // Exceções do roteiro da demo (o seed é recriado a cada login, o estado sempre volta):
  // - aporte/resgate do cofrinho — o gesto "encher o cofrinho" é o passo 7;
  // - plano da IA e chat — passos 5 e 6 (não alteram dados financeiros, só a cota de uso).
  const demoAllowed =
    req.method === 'POST' &&
    (/^\/piggy-banks\/[^/]+\/(deposit|withdraw)$/.test(req.path) || req.path === '/ai/plan' || req.path === '/assistant/chat');
  if (req.auth.isDemo && !demoAllowed && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    res.status(403).json({ error: 'A conta de demonstração é somente leitura.', readOnly: true });
    return;
  }
  next();
}
