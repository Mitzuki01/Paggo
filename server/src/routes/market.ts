import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { enrichMerchant, getCurrencyQuotes, getFinancialNews, getSubscriptionPrices } from '../utils/firecrawl.js';

/**
 * Dados de mercado para o Dashboard (Firecrawl + cache de 30min).
 * Sem chave/rede, responde os valores locais com source 'local'.
 */
export function createMarketRouter(): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/market/quotes', async (_req, res, next) => {
    try {
      res.json(await getCurrencyQuotes());
    } catch (err) {
      next(err);
    }
  });

  router.get('/market/subscriptions', async (_req, res, next) => {
    try {
      res.json(await getSubscriptionPrices());
    } catch (err) {
      next(err);
    }
  });

  router.get('/market/news', async (_req, res, next) => {
    try {
      res.json(await getFinancialNews());
    } catch (err) {
      next(err);
    }
  });

  /** ?name=IFOOD*1234 → comerciante enriquecido (GET para funcionar no token demo read-only). */
  router.get('/market/merchant', async (req, res, next) => {
    try {
      const name = typeof req.query.name === 'string' ? req.query.name : '';
      const info = await enrichMerchant(name);
      if (!info) {
        res.status(404).json({ error: 'Comerciante não identificado.' });
        return;
      }
      res.json(info);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
