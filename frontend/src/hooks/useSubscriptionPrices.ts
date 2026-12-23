import { useEffect, useState } from 'react';
import { apiRequest, readAuthToken } from '../services/apiClient';

/** Serviço → { plano: preço } (ex.: { netflix: { 'Padrão com anúncios': 20.9, … } }). */
export type SubscriptionPrices = Record<string, Record<string, number>>;

/**
 * Preços oficiais das assinaturas (GET /market/subscriptions, com cache e tabela local no servidor).
 * Sem login ou sem internet devolve `{}`: a tela só não mostra a comparação.
 */
export function useSubscriptionPrices() {
  const [prices, setPrices] = useState<SubscriptionPrices>({});

  useEffect(() => {
    if (!readAuthToken()) return;
    let active = true;
    apiRequest<{ services: { service: string; plans: { name: string; price: number }[] }[] }>('/market/subscriptions')
      .then((res) => {
        if (!active) return;
        const map: SubscriptionPrices = {};
        for (const s of res.services) map[s.service] = Object.fromEntries(s.plans.map((p) => [p.name, p.price]));
        setPrices(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return prices;
}
