import { buildSeed, withDemoHistory } from '../data/transactionSeed';
import type { Transaction } from '../types/transactions';
import type { AuthUser, UserFinancialProfile } from '../types/auth';
import { ApiUnavailableError, apiRequest, isDemoSession, readAuthToken } from './apiClient';
import { STORAGE_KEYS, readText, writeJson } from './storage';

/**
 * Transações da pessoa logada. O localStorage é o cache imediato (a tela abre sem esperar);
 * com sessão da API ativa, a lista é lida de GET /transactions e cada mudança é
 * espelhada com PUT /transactions — assim as somas do banco batem com a tela.
 */

function readLocal(user: AuthUser, profile: UserFinancialProfile): Transaction[] {
  try {
    const raw = readText(STORAGE_KEYS.transactions(user.id));
    if (raw) return withDemoHistory(user, profile, JSON.parse(raw));
  } catch {
    /* cai para as transações iniciais */
  }
  return buildSeed(user, profile);
}

export function loadTransactions(user: AuthUser, profile: UserFinancialProfile): Transaction[] {
  return readLocal(user, profile);
}

/**
 * Versão remota: sem token (ou API fora), devolve o cache local.
 * Servidor vazio = primeira sincronização da conta: sobe a lista local (ou o seed) para o banco.
 */
/**
 * Modo de espelho remoto:
 * - 'bulk': ainda não sincronizou — a próxima gravação sobe a lista inteira (PUT);
 * - 'per-id': sessão sincronizada — cada add/edit/remove vira POST/PUT/DELETE pontual
 *   (IDs estáveis, sem reescrever a lista; em falha volta para 'bulk' como rede de segurança);
 * - 'off': API fora ou conta demo — só o cache local trabalha.
 */
let remoteSync: 'bulk' | 'per-id' | 'off' = 'bulk';

export async function loadTransactionsRemote(user: AuthUser, profile: UserFinancialProfile): Promise<Transaction[]> {
  if (!readAuthToken() || isDemoSession()) {
    remoteSync = 'off';
    return readLocal(user, profile);
  }
  try {
    const res = await apiRequest<{ items: Transaction[] }>('/transactions');
    if (res.items.length) {
      writeJson(STORAGE_KEYS.transactions(user.id), res.items);
      remoteSync = 'per-id';
      return res.items;
    }
    const local = readLocal(user, profile);
    // Primeira sincronização da conta: sobe a lista local inteira com os IDs dela.
    await apiRequest('/transactions', { method: 'PUT', body: JSON.stringify({ items: local }) });
    remoteSync = 'per-id';
    return local;
  } catch (err) {
    remoteSync = 'off';
    if (err instanceof ApiUnavailableError) return readLocal(user, profile);
    return readLocal(user, profile);
  }
}

/** Assinantes do estado de sync pendente (a UI mostra o aviso "não sincronizado"). */
type SyncListener = (pending: boolean) => void;
const syncListeners = new Set<SyncListener>();
const setSyncPending = (value: boolean) => {
  if (syncPending === value) return;
  syncPending = value;
  for (const l of syncListeners) l(value);
};
/** Escuta mudanças do estado "há alterações não sincronizadas". Devolve a limpeza. */
export const onSyncPending = (listener: SyncListener) => {
  syncListeners.add(listener);
  return () => syncListeners.delete(listener);
};

/** Falhou remoto? Volta para 'bulk': a próxima gravação reenvia a lista inteira. */
const failToBulk = () => {
  setSyncPending(true);
  remoteSync = 'bulk';
};

/** POST /transactions com o ID do cliente (upsert no servidor — retry e "desfazer" seguros). */
export function pushRemoteTransaction(t: Transaction): void {
  if (remoteSync !== 'per-id' || !readAuthToken() || isDemoSession()) return;
  apiRequest('/transactions', { method: 'POST', body: JSON.stringify(t) })
    .then(() => {
      setSyncPending(false);
    })
    .catch(failToBulk);
}

export function patchRemoteTransaction(t: Transaction): void {
  if (remoteSync !== 'per-id' || !readAuthToken() || isDemoSession()) return;
  apiRequest(`/transactions/${encodeURIComponent(t.id)}`, { method: 'PUT', body: JSON.stringify(t) })
    .then(() => {
      setSyncPending(false);
    })
    .catch(failToBulk);
}

export function removeRemoteTransaction(id: string): void {
  if (remoteSync !== 'per-id' || !readAuthToken() || isDemoSession()) return;
  apiRequest(`/transactions/${encodeURIComponent(id)}`, { method: 'DELETE' })
    .then(() => {
      setSyncPending(false);
    })
    .catch(failToBulk);
}

/** Enfileira o espelho na API: se a rede falhar, marca a sessão como "pendente"
 * e a próxima gravação (ou a próxima carga remota) já reenvia a lista inteira. */
let syncPending = false;

async function mirrorToApi(items: Transaction[], attempt = 0): Promise<void> {
  try {
    await apiRequest('/transactions', { method: 'PUT', body: JSON.stringify({ items }) });
    setSyncPending(false);
    remoteSync = 'per-id';
  } catch {
    setSyncPending(true);
    console.warn('[paggo] transações não sincronizadas — nova tentativa agendada.');
    if (attempt < 2) setTimeout(() => void mirrorToApi(items, attempt + 1), 3000 * (attempt + 1));
  }
}

/** Salva a lista inteira: cache local sempre; PUT inteiro só antes da primeira
 * sincronização ('bulk') — depois disso as mutações per-id cuidam do espelho. */
export function saveTransactions(userId: string, items: Transaction[]) {
  writeJson(STORAGE_KEYS.transactions(userId), items);
  if (remoteSync !== 'bulk' || !readAuthToken() || isDemoSession()) return;
  void mirrorToApi(items);
}

/** Indica se a última tentativa de sincronizar transações falhou (UI pode mostrar aviso). */
export const hasPendingSync = () => syncPending;

/** Tenta sincronizar agora (banner "tentar de novo" / evento 'online'). */
export function retrySyncNow(_userId: string, items: Transaction[]): void {
  if (!readAuthToken() || isDemoSession()) return;
  void mirrorToApi(items);
}
