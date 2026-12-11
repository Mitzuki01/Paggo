import type { NextFunction, Request, Response } from 'express';

/**
 * Rate limit simples em memória (janela deslizante por IP+rota).
 * Suficiente para um processo; na escala, trocar por Redis compartilhado.
 * `key` acrescenta uma identidade extra ao balde (ex.: e-mail do login) —
 * sem ela, quem divide IP (proxy, NAT de empresa) cai no mesmo limite.
 */
interface Bucket {
  stamps: number[];
}
const buckets = new Map<string, Bucket>();

export function rateLimit(options: {
  windowMs: number;
  max: number;
  key?: (req: Request) => string;
}): (req: Request, res: Response, next: NextFunction) => void {
  const { windowMs, max, key } = options;
  return (req, res, next) => {
    if (process.env.NODE_ENV === 'test') {
      next();
      return;
    }
    const identity = key ? `:${key(req)}` : '';
    const bucketKey = `${req.ip ?? 'unknown'}${identity}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    const bucket = buckets.get(bucketKey) ?? { stamps: [] };
    bucket.stamps = bucket.stamps.filter((t) => now - t < windowMs);
    if (bucket.stamps.length >= max) {
      res.set('Retry-After', String(Math.ceil((windowMs - (now - bucket.stamps[0])) / 1000)));
      res.status(429).json({ error: 'Muitas tentativas. Tente de novo em instantes.' });
      return;
    }
    bucket.stamps.push(now);
    buckets.set(bucketKey, bucket);
    next();
  };
}

/** Teto por IP em todo o /auth — rede de segurança contra volume anormal. */
export const authRateLimit = rateLimit({ windowMs: 60_000, max: 60 });

/**
 * Login: por e-mail+IP. Um usuário errando a própria senha esgota só o balde dele —
 * não trava outras pessoas que dividem o mesmo IP (Render/proxy, rede de empresa).
 */
export const loginRateLimit = rateLimit({
  windowMs: 60_000,
  max: 10,
  key: (req) => String(req.body?.email ?? '').trim().toLowerCase().slice(0, 254),
});
