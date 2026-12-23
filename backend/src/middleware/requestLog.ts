import type { NextFunction, Request, Response } from 'express';

/**
 * Log de requisições para o monitoramento da demo (Dia 9): uma linha por
 * chamada nos logs do Render, sem dados pessoais — só método, rota, status e
 * tempo. /api/health fica de fora porque o health check do Render pinga
 * sozinho e inundaria o log.
 */
export function requestLog(req: Request, res: Response, next: NextFunction): void {
  if (req.path === '/api/health') {
    next();
    return;
  }
  const start = Date.now();
  res.on('finish', () => {
    // req.path (sem query string): não vaza e-mail, token nem corpo no log.
    console.log(`[paggo] ${req.method} ${req.baseUrl}${req.path} -> ${res.statusCode} (${Date.now() - start}ms)`);
  });
  next();
}
