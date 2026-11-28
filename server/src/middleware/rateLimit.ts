import type { NextFunction, Request, Response } from 'express';

/**
 * Rate limit simples em memória (janela deslizante por IP+rota).
 * Suficiente para um processo; na escala, trocar por Redis compartilhado.
 */
interface Bucket {
  stamps: number[];
}
const buckets = new Map<string, Bucket>();

export function rateLimit(options: { windowMs: number; max: number }): (req: Request, res: Response, next: NextFunction) => void {
  const { windowMs, max } = options;
  return (req, res, next) => {
    if (process.env.NODE_ENV === 'test') {
      next();
      return;
    }
    const key = `${req.ip ?? 'unknown'}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    const bucket = buckets.get(key) ?? { stamps: [] };
    bucket.stamps = bucket.stamps.filter((t) => now - t < windowMs);
    if (bucket.stamps.length >= max) {
      res.set('Retry-After', String(Math.ceil((windowMs - (now - bucket.stamps[0])) / 1000)));
      res.status(429).json({ error: 'Muitas tentativas. Tente de novo em instantes.' });
      return;
    }
    bucket.stamps.push(now);
    buckets.set(key, bucket);
    next();
  };
}

/** Auth é o alvo de brute force: 10 tentativas/minuto por IP+endpoint. */
export const authRateLimit = rateLimit({ windowMs: 60_000, max: 10 });

/**
 * Check-email/check-cpf revelam existência de conta (enumeração).
 * A resposta booleana é mantida para a UX do cadastro, mas com limite
 * mais apertado (5/min) — varrer a base de e-mails/CPFs fica impraticável.
 */
export const lookupRateLimit = rateLimit({ windowMs: 60_000, max: 5 });
