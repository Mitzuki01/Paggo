import { DEMO_PROFILE } from '../data/defaultFinancialProfile';
import { DEMO_EMAIL, DEMO_USER_ID } from '../constants/demo';
import type { AuthUser, SignupDetails, UserFinancialProfile } from '../types/auth';
import {
  ApiError,
  ApiUnavailableError,
  apiRequest,
  isDemoSession,
  readAuthToken,
  writeAuthToken,
} from './apiClient';
import { STORAGE_KEYS, clearSensitiveLocalData, readJson, removeItem, writeJson } from './storage';

/**
 * Camada de autenticação e perfil do Paggo.
 * Usa a API Node.js + PostgreSQL quando disponível e mantém fallback em localStorage
 * caso o protótipo seja aberto sem servidor rodando.
 */

const sameEmail = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

interface AuthApiResponse {
  token: string;
  user: AuthUser;
}

interface GoogleApiResponse {
  needsSignup?: boolean;
  signupToken?: string;
  profile?: { name: string; email: string };
  token?: string;
  user?: AuthUser;
}

// ---------- Sessão (quem está logado) ----------

export const readActiveUser = (): AuthUser | null => readJson<AuthUser | null>(STORAGE_KEYS.activeUser, null);

export function writeActiveUser(user: AuthUser | null) {
  if (user) {
    writeJson(STORAGE_KEYS.activeUser, user);
  } else {
    removeItem(STORAGE_KEYS.activeUser);
    writeAuthToken(null);
    // Logout/sessão expirada: apaga contas e caches por usuário do navegador.
    clearSensitiveLocalData();
  }
}

export const hasBackendToken = (): boolean => Boolean(readAuthToken());

// ---------- Contas cadastradas (fallback local) ----------

export const readAccounts = (): AuthUser[] => readJson<AuthUser[]>(STORAGE_KEYS.accounts, []);

function writeAccounts(accounts: AuthUser[]) {
  if (!writeJson(STORAGE_KEYS.accounts, accounts)) console.error('Erro ao salvar contas no navegador.');
}

function cacheAccount(user: AuthUser) {
  writeAccounts([...readAccounts().filter((a) => a.id !== user.id && !sameEmail(a.email, user.email)), user]);
}

export const findAccountByEmail = (email: string) => readAccounts().find((acc) => sameEmail(acc.email, email));


export function createAccount(name: string, email: string, details?: SignupDetails): AuthUser {
  const newUser: AuthUser = {
    id: `usr_${Date.now()}`,
    name,
    email,
    isConfigured: false,
    ...(details ?? {}),
    profile: {
      salary: 0,
      extraIncome: 0,
      fixedBills: [],
      subscriptions: [],
      categoryBudgets: [],
      piggyBanks: [],
    },
  };
  writeAccounts([...readAccounts().filter((a) => a.email !== email), newUser]);
  return newUser;
}

export function saveProfile(user: AuthUser, profile: UserFinancialProfile): AuthUser {
  const updatedUser: AuthUser = { ...user, isConfigured: true, profile };
  writeAccounts(readAccounts().map((acc) => (acc.id === user.id ? updatedUser : acc)));
  return updatedUser;
}

export const buildDemoUser = (): AuthUser => ({
  id: DEMO_USER_ID,
  name: 'Júlia Mendes',
  email: DEMO_EMAIL,
  isConfigured: true,
  profile: DEMO_PROFILE,
});

// ---------- Operações integradas à API Node.js + PostgreSQL ----------

export async function fetchCurrentSessionUser(): Promise<AuthUser | null> {
  if (!readAuthToken()) return null;
  try {
    const res = await apiRequest<{ user: AuthUser }>('/auth/me');
    cacheAccount(res.user);
    return res.user;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      writeAuthToken(null);
      return null;
    }
    if (err instanceof ApiUnavailableError) {
      return readActiveUser();
    }
    return readActiveUser();
  }
}

// Sem "este e-mail/CPF já tem conta?" antes do cadastro: o servidor não responde mais isso
// (evita descobrir quem usa o Paggo). O aviso vem só no POST /auth/register, sem dizer qual dado.

export async function loginRemote(email: string, password: string): Promise<AuthUser | null> {
  try {
    const res = await apiRequest<AuthApiResponse>('/auth/login', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({ email, password }),
    });
    writeAuthToken(res.token);
    cacheAccount(res.user);
    return res.user;
  } catch (err) {
    if (err instanceof ApiError && (err.status === 400 || err.status === 401)) {
      return null;
    }
    if (err instanceof ApiUnavailableError) {
      const found = findAccountByEmail(email);
      if (found) return found;
      return null;
    }
    throw err;
  }
}

export async function loginAsDemoRemote(): Promise<AuthUser> {
  try {
    const res = await apiRequest<AuthApiResponse>('/auth/demo', {
      method: 'POST',
      skipAuth: true,
    });
    writeAuthToken(res.token);
    cacheAccount(res.user);
    return res.user;
  } catch (err) {
    if (err instanceof ApiUnavailableError) {
      writeAuthToken(null);
      return buildDemoUser();
    }
    throw err;
  }
}

export async function registerRemote(
  name: string,
  email: string,
  password: string,
  details?: SignupDetails,
): Promise<AuthUser> {
  try {
    const res = await apiRequest<AuthApiResponse>('/auth/register', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({
        name,
        email,
        password,
        cpf: details?.cpf ?? '',
        birthDate: details?.birthDate ?? '',
        termsAcceptedAt: details?.termsAcceptedAt,
        provider: details?.provider ?? 'email',
        signupToken: details?.signupToken,
      }),
    });
    writeAuthToken(res.token);
    cacheAccount(res.user);
    return res.user;
  } catch (err) {
    if (err instanceof ApiUnavailableError) {
      return createAccount(name, email, details);
    }
    throw err;
  }
}

export async function loginWithGoogleRemote(payload: {
  idToken?: string;
  accessToken?: string;
  mockProfile?: { name: string; email: string };
}): Promise<
  | { status: 'logged_in'; user: AuthUser }
  | { status: 'needs_signup'; profile: { name: string; email: string; signupToken: string } }
> {
  try {
    const res = await apiRequest<GoogleApiResponse>('/auth/google', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify(payload),
    });
    if (res.token && res.user) {
      writeAuthToken(res.token);
      cacheAccount(res.user);
      return { status: 'logged_in', user: res.user };
    }
    if (res.needsSignup && res.profile && res.signupToken) {
      return { status: 'needs_signup', profile: { ...res.profile, signupToken: res.signupToken } };
    }
    throw new Error('Resposta inesperada do login com Google.');
  } catch (err) {
    if (err instanceof ApiUnavailableError) {
      const email = payload.mockProfile?.email;
      if (email) {
        const existing = findAccountByEmail(email);
        if (existing) return { status: 'logged_in', user: existing };
        return {
          status: 'needs_signup',
          profile: { name: payload.mockProfile!.name, email, signupToken: '' },
        };
      }
    }
    throw err;
  }
}

/**
 * Salva o perfil (limites, boletos, assinaturas, cofrinhos) no navegador e no servidor.
 * `saved: false` = o servidor não guardou (fora do ar ou recusou): a tela precisa avisar.
 * Sem sessão da API ou na conta demo (somente leitura) o perfil é só local, e isso não é falha.
 */
export async function saveProfileRemote(
  user: AuthUser,
  profile: UserFinancialProfile,
): Promise<{ user: AuthUser; saved: boolean }> {
  const localUpdated = saveProfile(user, profile);
  if (!readAuthToken() || isDemoSession()) return { user: localUpdated, saved: true };

  try {
    const res = await apiRequest<{ user: AuthUser }>('/onboarding', {
      method: 'POST',
      body: JSON.stringify(profile),
    });
    cacheAccount(res.user);
    return { user: res.user, saved: true };
  } catch (err) {
    console.warn('[paggo] perfil não salvo no servidor:', err instanceof Error ? err.message : err);
    return { user: localUpdated, saved: false };
  }
}

/**
 * Direito de exclusão (LGPD): apaga a conta no servidor e limpa a sessão local.
 * `confirmation` = senha da conta (e-mail/senha) ou o próprio e-mail (conta Google).
 */
export async function deleteAccountRemote(confirmation: { password?: string; email?: string }): Promise<void> {
  try {
    await apiRequest('/auth/account', { method: 'DELETE', body: JSON.stringify(confirmation) });
  } finally {
    writeAuthToken(null);
  }
}

export async function forgotPasswordRemote(email: string): Promise<string | null> {
  const res = await apiRequest<{ devResetToken?: string }>('/auth/forgot-password', {
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify({ email }),
  });
  return res.devResetToken ?? null;
}

export async function resetPasswordRemote(token: string, password: string): Promise<void> {
  await apiRequest('/auth/reset-password', {
    method: 'POST',
    skipAuth: true,
    body: JSON.stringify({ token, password }),
  });
}

/** Pede o link de confirmação; em dev/teste o ticket volta no corpo. */
export async function sendEmailVerificationRemote(): Promise<string | null> {
  const res = await apiRequest<{ devVerifyToken?: string }>('/auth/send-verification', { method: 'POST' });
  return res.devVerifyToken ?? null;
}

export async function verifyEmailRemote(token: string): Promise<void> {
  await apiRequest('/auth/verify-email', { method: 'POST', body: JSON.stringify({ token }) });
}

export interface SavePhoneResult {
  user: AuthUser;
  /** true = número ainda não confirmado — é preciso digitar o código do WhatsApp. */
  pendingVerification: boolean;
  /** Em dev/teste sem Nvoip, o código volta aqui para o fluxo continuar. */
  devCode?: string;
}

/**
 * Cadastra (ou remove, com string vazia) o WhatsApp dos lembretes.
 * O número NÃO passa a valer de imediato: o servidor manda um código pelo
 * WhatsApp e só confirma com verifyPhoneRemote — um dígito errado não recebe
 * os dados de outra pessoa.
 */
export async function savePhoneRemote(phone: string): Promise<SavePhoneResult> {
  const res = await apiRequest<{ user: AuthUser | null; pendingVerification?: boolean; devCode?: string }>(
    '/profile/phone',
    {
      method: 'PUT',
      body: JSON.stringify({ phone }),
    },
  );
  const active = readActiveUser();
  if (!res.user || !active) throw new ApiError(500, 'Resposta inesperada do servidor.');
  const merged: AuthUser = { ...active, hasPhone: res.user.hasPhone, phoneMasked: res.user.phoneMasked };
  writeActiveUser(merged);
  cacheAccount(merged);
  return { user: merged, pendingVerification: res.pendingVerification === true, devCode: res.devCode };
}

/** Confirma o número com o código de 6 dígitos recebido no WhatsApp. */
export async function verifyPhoneRemote(code: string): Promise<AuthUser> {
  const res = await apiRequest<{ user: AuthUser | null }>('/profile/phone/verify', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
  const active = readActiveUser();
  if (!res.user || !active) throw new ApiError(500, 'Resposta inesperada do servidor.');
  const merged: AuthUser = { ...active, hasPhone: res.user.hasPhone, phoneMasked: res.user.phoneMasked };
  writeActiveUser(merged);
  cacheAccount(merged);
  return merged;
}

/** Envia um lembrete pelo WhatsApp agora ('bill' = boletos, 'saving' = meta). */
export async function sendWhatsAppReminderRemote(type: 'bill' | 'saving'): Promise<void> {
  await apiRequest('/reminders/whatsapp', { method: 'POST', body: JSON.stringify({ type }) });
}

/** Encerra a sessão no servidor (revoga o token até a expiração natural). */
export async function logoutRemote(): Promise<void> {
  try {
    await apiRequest('/auth/logout', { method: 'POST' });
  } finally {
    /* a limpeza local é responsabilidade do AuthContext */
  }
}
