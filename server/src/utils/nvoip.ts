import { env } from '../config/env.js';

/**
 * Cliente mínimo da Nvoip (WhatsApp Business API oficial da Meta, via Nvoip).
 *
 * Fluxo: OAuth2 client_credentials em https://api.nvoip.com.br/auth/oauth2/token
 * (form-urlencoded) → Bearer nas chamadas da API v3.
 * WhatsApp só aceita templates aprovados pela Meta — não existe texto livre.
 *
 * Contrato real do POST /v3/wa/sendTemplates (conferido no SDK oficial nvoip-node):
 *   { idTemplate, instance, destination, language: 'pt_BR',
 *     bodyVariables?: string[], headerVariables?: string[] }
 * `idTemplate` é o ID do template aprovado (não o nome) — pego via
 * GET /v3/wa/listTemplates ou no painel Nvoip. Os templates do Paggo devem ter
 * 2 variáveis de texto no corpo: {{1}} = primeiro nome, {{2}} = mensagem pronta.
 */

const API_BASE = 'https://api.nvoip.com.br';
const TOKEN_URL = `${API_BASE}/auth/oauth2/token`;
const SEND_TEMPLATE_URL = `${API_BASE}/v3/wa/sendTemplates`;
const LIST_TEMPLATES_URL = `${API_BASE}/v3/wa/listTemplates`;

/** Lembretes de WhatsApp ligados? Exige as 3 credenciais da conta Nvoip. */
export const nvoipConfigured = (): boolean =>
  Boolean(env.nvoipClientId && env.nvoipClientSecret && env.nvoipInstance);

interface TokenCache {
  token: string;
  expiresAt: number;
}

let tokenCache: TokenCache | null = null;

async function getAccessToken(): Promise<string> {
  // Renova 60s antes de expirar para não cortar uma chamada no meio.
  if (tokenCache && tokenCache.expiresAt > Date.now() + 60_000) return tokenCache.token;

  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: env.nvoipClientId,
    client_secret: env.nvoipClientSecret,
  });
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Nvoip auth falhou (${res.status}): ${detail.slice(0, 200)}`);
  }
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) throw new Error('Nvoip auth não retornou access_token.');

  tokenCache = {
    token: data.access_token,
    expiresAt: Date.now() + Math.max(60, data.expires_in ?? 3600) * 1000,
  };
  return tokenCache.token;
}

export interface WhatsAppTemplateMessage {
  /** Telefone destino em formato internacional sem "+" nem espaços (ex.: 5511999998888). */
  to: string;
  /** ID do template aprovado na Meta/Nvoip (não o nome — ver env.NVOIP_TEMPLATE_*). */
  templateId: string;
  /** Valores das variáveis do corpo do template, na ordem ({{1}}, {{2}}...). */
  bodyVariables: string[];
}

/**
 * Envia um template de WhatsApp aprovado. Lança erro com a mensagem da Nvoip
 * em caso de falha — quem chama decide se vira 502 para o usuário.
 */
export async function sendWhatsAppTemplate(msg: WhatsAppTemplateMessage): Promise<void> {
  if (!nvoipConfigured()) throw new Error('Integração WhatsApp (Nvoip) não configurada.');

  const token = await getAccessToken();
  const res = await fetch(SEND_TEMPLATE_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      instance: env.nvoipInstance,
      destination: msg.to,
      language: 'pt_BR',
      idTemplate: msg.templateId,
      ...(msg.bodyVariables.length > 0 ? { bodyVariables: msg.bodyVariables } : {}),
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    // 401: token pode ter sido revogado antes do cache — invalida o cache.
    if (res.status === 401) tokenCache = null;
    throw new Error(`Nvoip sendTemplates falhou (${res.status}): ${detail.slice(0, 300)}`);
  }
}

/** Lista os templates aprovados da conta (debug/diagnóstico). */
export async function listWhatsAppTemplates(): Promise<unknown> {
  const token = await getAccessToken();
  const res = await fetch(LIST_TEMPLATES_URL, { headers: { Authorization: `Bearer ${token}` } });
  const text = await res.text();
  if (!res.ok) throw new Error(`Nvoip listTemplates falhou (${res.status}): ${text.slice(0, 300)}`);
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
