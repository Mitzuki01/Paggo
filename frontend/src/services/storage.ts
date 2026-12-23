/**
 * Único ponto do app que fala com o armazenamento do navegador (localStorage).
 * Quando o back-end Node.js existir, os services que usam este arquivo passam a chamar a API,
 * e as telas não precisam mudar.
 *
 * Todas as funções engolem erros (modo anônimo, cota cheia, JSON quebrado):
 * guardar dados no navegador é sempre opcional no protótipo.
 */

/**
 * Chaves usadas hoje. Mudar um nome faz o app não achar mais o que já estava salvo
 * no navegador com o nome antigo.
 */
export const STORAGE_KEYS = {
  activeUser: 'paggo_active_user',
  accounts: 'paggo_registered_accounts',
  authToken: 'paggo_auth_token',
  prefs: 'paggo_login_prefs',
  rememberEmail: 'paggo_remember_email',
  /** Idioma escolhido: "pt" ou "en" (#17). */
  lang: 'paggo_lang',
  dashboardTheme: 'paggo_theme',
  activePage: 'paggo_page',
  /** Dentro de Transações: "lancamentos" ou "limites". */
  transactionsView: 'paggo_transactions_view',
  onboardingDraft: (userId: string) => `paggo_onboarding_draft_${userId}`,
  /** Respostas do cartão "Seu primeiro mês no Paggo" do Início ("Fazer depois", "Ainda não"). */
  welcome: (userId: string) => `paggo_welcome_${userId}`,
  transactions: (userId: string) => `paggo_transactions_${userId}`,
} as const;

/** Texto salvo na chave, ou null se não existir / não der para ler. */
export function readText(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Salva um texto. Devolve false se o navegador recusar. */
export function writeText(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** Lê e converte JSON. Devolve `fallback` se não existir ou estiver quebrado. */
export function readJson<T>(key: string, fallback: T): T {
  const raw = readText(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/** Salva um valor como JSON. Devolve false se o navegador recusar. */
export function writeJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Apaga a chave (sem erro se ela não existir). */
export function removeItem(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* opcional */
  }
}

/**
 * Nomes antigos (do tempo do ConsumIQ), trocados por paggo_* na #40 sem migração.
 * Só são apagados: podem guardar contas com CPF de quem testou o app antes da troca,
 * e o app não lê mais essas chaves — sem isso ficariam esquecidas no navegador.
 */
const LEGACY_KEYS = ['consumiq_active_user', 'consumiq_registered_accounts'];

export function removeLegacyKeys() {
  for (const key of LEGACY_KEYS) removeItem(key);
}

/**
 * CPF e data de nascimento não podem ficar no navegador (LGPD, #36). Versões antigas guardavam
 * os dois na conta criada sem servidor; isto apaga o que tiver sobrado. Roda ao abrir o app.
 */
export function removeStoredPersonalData() {
  const strip = (item: unknown): boolean => {
    if (!item || typeof item !== 'object') return false;
    const obj = item as Record<string, unknown>;
    const had = 'cpf' in obj || 'birthDate' in obj;
    delete obj.cpf;
    delete obj.birthDate;
    return had;
  };
  const accounts = readJson<unknown>(STORAGE_KEYS.accounts, null);
  if (Array.isArray(accounts) && accounts.map(strip).some(Boolean)) writeJson(STORAGE_KEYS.accounts, accounts);
  const active = readJson<unknown>(STORAGE_KEYS.activeUser, null);
  if (strip(active)) writeJson(STORAGE_KEYS.activeUser, active);
}

/**
 * Dados sensíveis que NÃO podem sobrar no navegador depois do logout:
 * contas cadastradas localmente (perfis com salário, boletos, metas) e os
 * caches por usuário (transações, rascunho do onboarding). Em computador
 * compartilhado, qualquer um abriria o DevTools e leria tudo.
 * Preferências de interface (tema, letra, página) e o e-mail lembrado ficam.
 */
export function clearSensitiveLocalData() {
  removeItem(STORAGE_KEYS.accounts);
  const prefixes = ['paggo_transactions_', 'paggo_onboarding_draft_'];
  try {
    // Varre de trás para frente: remover enquanto itera é seguro assim.
    // transactions_view é só a aba aberta ("lançamentos"/"limites") — não é dado pessoal.
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key === STORAGE_KEYS.transactionsView) continue;
      if (key && prefixes.some((p) => key.startsWith(p))) localStorage.removeItem(key);
    }
  } catch {
    /* sem localStorage: nada a limpar */
  }
}
