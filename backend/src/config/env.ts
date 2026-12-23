import 'dotenv/config';
import { z } from 'zod';

export interface EnvConfig {
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  lgpdEncryptionKey: string;
  lgpdHashSecret: string;
  googleClientId: string;
  corsOrigin: string;
  geminiApiKey: string;
  geminiModel: string;
  /** Firecrawl (scraping) — cotações e insights. Sem chave, usa fallback local. */
  firecrawlApiKey: string;
  /** Liga a conta demo (/auth/demo e login demo). Desligada por padrão. */
  enableDemo: boolean;
  /** Senha da conta demo — obrigatória para login demo quando ENABLE_DEMO=true. */
  demoPassword: string;
  /** SMTP transacional (ex.: smtps://user:pass@host). Obrigatório em produção — verificação e reset dependem dele. */
  smtpUrl: string;
  /** Remetente dos e-mails transacionais. */
  mailFrom: string;
  /** URL pública do app — base dos links de verificação/reset enviados por e-mail. */
  appUrl: string;
  /** Nvoip (WhatsApp Business API): credenciais OAuth client_credentials. */
  nvoipClientId: string;
  nvoipClientSecret: string;
  /** Nome da instância WhatsApp conectada no painel Nvoip. */
  nvoipInstance: string;
  /** Templates aprovados na Meta/Nvoip (variáveis: {{1}} nome, {{2}} mensagem). */
  nvoipTemplateBillId: string;
  nvoipTemplateSavingId: string;
  nvoipTemplateVerifyId: string;
  /** Serpro (validação de CPF na Receita): consumer key/secret do contrato. */
  serproConsumerKey: string;
  serproConsumerSecret: string;
}

const DEV_DEFAULTS = {
  databaseUrl: 'postgresql://paggo:paggo_dev_password@localhost:5432/paggo?schema=public',
  jwtSecret: 'paggo-dev-jwt-secret-change-in-prod',
  lgpdEncryptionKey: 'paggo-dev-lgpd-aes256-secret-key-32b',
  lgpdHashSecret: 'paggo-dev-lgpd-hmac-secret-key',
  corsOrigin: 'http://localhost:5173',
} as const;

const rawSchema = z.object({
  NODE_ENV: z.string().optional(),
  PORT: z.coerce.number().int().positive().optional(),
  DATABASE_URL: z.string().trim().min(1).optional(),
  JWT_SECRET: z.string().trim().optional(),
  LGPD_ENCRYPTION_KEY: z.string().trim().optional(),
  LGPD_HASH_SECRET: z.string().trim().optional(),
  GOOGLE_CLIENT_ID: z.string().trim().optional(),
  CORS_ORIGIN: z.string().trim().optional(),
  GEMINI_API_KEY: z.string().trim().optional(),
  GEMINI_MODEL: z.string().trim().optional(),
  FIRECRAWL_API_KEY: z.string().trim().optional(),
  ENABLE_DEMO: z.string().optional(),
  DEMO_PASSWORD: z.string().optional(),
  SMTP_URL: z.string().trim().optional(),
  MAIL_FROM: z.string().trim().optional(),
  APP_URL: z.string().trim().optional(),
  NVOIP_CLIENT_ID: z.string().trim().optional(),
  NVOIP_CLIENT_SECRET: z.string().trim().optional(),
  NVOIP_INSTANCE: z.string().trim().optional(),
  NVOIP_TEMPLATE_BILL_ID: z.string().trim().optional(),
  NVOIP_TEMPLATE_SAVING_ID: z.string().trim().optional(),
  NVOIP_TEMPLATE_VERIFY_ID: z.string().trim().optional(),
  SERPRO_CONSUMER_KEY: z.string().trim().optional(),
  SERPRO_CONSUMER_SECRET: z.string().trim().optional(),
});

/** Segredos que precisam ser explícitos, fortes e únicos em produção. */
const SECRET_VARS = ['JWT_SECRET', 'LGPD_ENCRYPTION_KEY', 'LGPD_HASH_SECRET'] as const;

/**
 * Monta a configuração validada. Em produção, qualquer problema reúne
 * todas as falhas numa única mensagem e interrompe a inicialização.
 */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): EnvConfig {
  const parsed = rawSchema.safeParse(source);
  if (!parsed.success) {
    throw new Error(
      `[env] Variáveis de ambiente inválidas:\n${parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n')}`,
    );
  }
  const raw = parsed.data;
  const isProd = raw.NODE_ENV === 'production';

  const problems: string[] = [];
  const pick = (
    key: 'DATABASE_URL' | 'JWT_SECRET' | 'LGPD_ENCRYPTION_KEY' | 'LGPD_HASH_SECRET' | 'CORS_ORIGIN',
    devValue: string,
  ): string => {
    const value = raw[key];
    if (value) return value;
    if (isProd) problems.push(`${key} é obrigatório em produção.`);
    return devValue;
  };

  const databaseUrl = pick('DATABASE_URL', DEV_DEFAULTS.databaseUrl);
  const jwtSecret = pick('JWT_SECRET', DEV_DEFAULTS.jwtSecret);
  const lgpdEncryptionKey = pick('LGPD_ENCRYPTION_KEY', DEV_DEFAULTS.lgpdEncryptionKey);
  const lgpdHashSecret = pick('LGPD_HASH_SECRET', DEV_DEFAULTS.lgpdHashSecret);
  const corsOrigin = pick('CORS_ORIGIN', DEV_DEFAULTS.corsOrigin);

  if (isProd) {
    const secrets: Record<(typeof SECRET_VARS)[number], [string, string]> = {
      JWT_SECRET: [jwtSecret, DEV_DEFAULTS.jwtSecret],
      LGPD_ENCRYPTION_KEY: [lgpdEncryptionKey, DEV_DEFAULTS.lgpdEncryptionKey],
      LGPD_HASH_SECRET: [lgpdHashSecret, DEV_DEFAULTS.lgpdHashSecret],
    };
    for (const key of SECRET_VARS) {
      const [value, devValue] = secrets[key];
      if (value === devValue && raw[key]) problems.push(`${key} está igual ao valor de desenvolvimento.`);
      else if (value.length > 0 && value.length < 32) problems.push(`${key} precisa ter pelo menos 32 caracteres.`);
    }
    if (raw.DATABASE_URL && databaseUrl === DEV_DEFAULTS.databaseUrl)
      problems.push('DATABASE_URL está igual ao valor de desenvolvimento.');
    if (raw.CORS_ORIGIN && corsOrigin === DEV_DEFAULTS.corsOrigin)
      problems.push('CORS_ORIGIN está igual ao valor de desenvolvimento.');
    if (corsOrigin.split(',').some((o) => o.trim() === '*')) problems.push('CORS_ORIGIN não aceita curinga (*) em produção.');
    // Sem SMTP os fluxos de verificação e recuperação de senha não funcionam de verdade.
    if (!raw.SMTP_URL) problems.push('SMTP_URL é obrigatório em produção (verificação de e-mail e reset de senha).');
    if (!raw.APP_URL) problems.push('APP_URL é obrigatório em produção (links enviados por e-mail).');
    if (problems.length > 0) {
      throw new Error(`[env] Configuração insegura para produção:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    }
  } else {
    const defaulted = (
      [
        ['DATABASE_URL', databaseUrl],
        ['JWT_SECRET', jwtSecret],
        ['LGPD_ENCRYPTION_KEY', lgpdEncryptionKey],
        ['LGPD_HASH_SECRET', lgpdHashSecret],
        ['CORS_ORIGIN', corsOrigin],
      ] as const
    ).filter(([key]) => !raw[key]);
    if (defaulted.length > 0) {
      console.warn(
        `[env] Usando valores padrão de desenvolvimento para: ${defaulted.map(([k]) => k).join(', ')}. ` +
          'Configure o .env — esses valores não servem para produção.',
      );
    }
  }

  return {
    port: raw.PORT ?? 3001,
    databaseUrl,
    jwtSecret,
    lgpdEncryptionKey,
    lgpdHashSecret,
    googleClientId: raw.GOOGLE_CLIENT_ID ?? '',
    corsOrigin,
    geminiApiKey: raw.GEMINI_API_KEY ?? '',
    geminiModel: raw.GEMINI_MODEL ?? 'gemini-3-flash-preview',
    firecrawlApiKey: raw.FIRECRAWL_API_KEY ?? '',
    enableDemo: raw.ENABLE_DEMO === 'true',
    demoPassword: raw.DEMO_PASSWORD ?? '',
    smtpUrl: raw.SMTP_URL ?? '',
    mailFrom: raw.MAIL_FROM ?? 'Paggo <noreply@paggo.app>',
    appUrl: (raw.APP_URL ?? 'http://localhost:5173').replace(/\/$/, ''),
    nvoipClientId: raw.NVOIP_CLIENT_ID ?? '',
    nvoipClientSecret: raw.NVOIP_CLIENT_SECRET ?? '',
    nvoipInstance: raw.NVOIP_INSTANCE ?? '',
    nvoipTemplateBillId: raw.NVOIP_TEMPLATE_BILL_ID ?? '',
    nvoipTemplateSavingId: raw.NVOIP_TEMPLATE_SAVING_ID ?? '',
    nvoipTemplateVerifyId: raw.NVOIP_TEMPLATE_VERIFY_ID ?? '',
    serproConsumerKey: raw.SERPRO_CONSUMER_KEY ?? '',
    serproConsumerSecret: raw.SERPRO_CONSUMER_SECRET ?? '',
  };
}

/**
 * Login Google simulado: desligado por padrão e nunca válido em produção,
 * mesmo que ALLOW_GOOGLE_MOCK=true vaze para o ambiente.
 * Lido ao vivo (não no import) para testes poderem alternar NODE_ENV.
 */
export const isGoogleMockAllowed = () =>
  process.env.ALLOW_GOOGLE_MOCK === 'true' && process.env.NODE_ENV !== 'production';

/**
 * Tokens de verificação/reset podem voltar na resposta da API (fluxo local sem SMTP).
 * Só em development/test EXPLÍCITOS — NODE_ENV indefinido (deploy esquecido) não vaza:
 * um deploy sem NODE_ENV não pode devolver senha de reset para quem souber o e-mail.
 */
export const devAuthTokensAllowed = () =>
  process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test';

let loadedEnv: EnvConfig;
try {
  loadedEnv = loadEnv();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}

// Nvoip é opcional: configuração parcial desliga o recurso em vez de quebrar a API.
const nvoipKeys = [loadedEnv.nvoipClientId, loadedEnv.nvoipClientSecret, loadedEnv.nvoipInstance];
if (nvoipKeys.some(Boolean) && !nvoipKeys.every(Boolean)) {
  console.warn(
    '[env] Nvoip parcialmente configurado — lembretes de WhatsApp desligados. ' +
      'Defina NVOIP_CLIENT_ID, NVOIP_CLIENT_SECRET e NVOIP_INSTANCE juntos.',
  );
}

// Serpro também: sem as 2 credenciais a validação de CPF fica só no dígito verificador.
const serproKeys = [loadedEnv.serproConsumerKey, loadedEnv.serproConsumerSecret];
if (serproKeys.some(Boolean) && !serproKeys.every(Boolean)) {
  console.warn(
    '[env] Serpro parcialmente configurado — validação de CPF na Receita desligada. ' +
      'Defina SERPRO_CONSUMER_KEY e SERPRO_CONSUMER_SECRET juntos.',
  );
}

export const env: EnvConfig = loadedEnv;
