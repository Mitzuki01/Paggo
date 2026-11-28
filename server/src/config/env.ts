import 'dotenv/config';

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
  /** Liga a conta demo (/auth/demo e login demo). Desligada por padrão. */
  enableDemo: boolean;
  /** Senha da conta demo — obrigatória para login demo quando ENABLE_DEMO=true. */
  demoPassword: string;
}

export const env: EnvConfig = {
  port: Number(process.env.PORT) || 3001,
  databaseUrl:
    process.env.DATABASE_URL?.trim() ||
    'postgresql://paggo:paggo_dev_password@localhost:5432/paggo?schema=public',
  jwtSecret: process.env.JWT_SECRET?.trim() || 'paggo-dev-jwt-secret-change-in-prod',
  lgpdEncryptionKey:
    process.env.LGPD_ENCRYPTION_KEY?.trim() || 'paggo-dev-lgpd-aes256-secret-key-32b',
  lgpdHashSecret: process.env.LGPD_HASH_SECRET?.trim() || 'paggo-dev-lgpd-hmac-secret-key',
  googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || '',
  corsOrigin: process.env.CORS_ORIGIN?.trim() || 'http://localhost:5173',
  geminiApiKey: process.env.GEMINI_API_KEY?.trim() || '',
  geminiModel: process.env.GEMINI_MODEL?.trim() || 'gemini-2.0-flash',
  enableDemo: process.env.ENABLE_DEMO === 'true',
  demoPassword: process.env.DEMO_PASSWORD?.trim() || '',
};

/**
 * Login Google simulado: desligado por padrão e nunca válido em produção,
 * mesmo que ALLOW_GOOGLE_MOCK=true vaze para o ambiente.
 * Lido ao vivo (não no import) para testes poderem alternar NODE_ENV.
 */
export const isGoogleMockAllowed = () =>
  process.env.ALLOW_GOOGLE_MOCK === 'true' && process.env.NODE_ENV !== 'production';
