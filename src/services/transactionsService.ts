import { buildSeed, withDemoHistory } from '../data/transactionSeed';
import type { Transaction } from '../types/transactions';
import type { AuthUser, UserFinancialProfile } from '../types/auth';
import { ApiError, apiRequest, isDemoSession, readAuthToken } from './apiClient';
import { STORAGE_KEYS, readText, writeJson } from './storage';

/**
 * Transações da pessoa logada. O localStorage é o cache imediato (a tela abre sem esperar);
 * com sessão da API ativa, o servidor é a verdade: a lista vem de GET /transactions e cada
 * mudança sobe como operação pontual (criar/editar/apagar por id) — nunca a lista inteira.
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

/** Assinantes do estado de sync pendente (a UI mostra o aviso "não sincronizado"). */
type SyncListener = (pending: boolean) => void;
const syncListeners = new Set<SyncListener>();
let syncPending = false;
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

/**
 * Estado do espelho remoto:
 * - 'init': o GET inicial ainda não terminou — NENHUMA gravação pode sair antes da leitura
 *   (uma lista local vazia ou antiga sobrescreveria o histórico do servidor);
 * - 'per-id': sessão sincronizada — cada add/edit/remove vira operação pontual por id;
 * - 'off': API fora ou conta demo — só o cache local trabalha.
 */
let remoteSync: 'init' | 'per-id' | 'off' = 'init';

const canSend = () => Boolean(readAuthToken()) && !isDemoSession();

/**
 * Fila de operações ainda não confirmadas pelo servidor. 'upsert' cobre criar e editar
 * (o POST aceita o id do cliente e faz upsert); 'delete' remove por id. A ordem é mantida
 * e um delete descarta upserts pendentes do mesmo id (editar e apagar offline não ressuscita).
 */
type PendingOp = { kind: 'upsert'; tx: Transaction } | { kind: 'delete'; id: string };
const pendingOps: PendingOp[] = [];

const enqueue = (op: PendingOp) => {
  const id = op.kind === 'delete' ? op.id : op.tx.id;
  for (let i = pendingOps.length - 1; i >= 0; i--) {
    const p = pendingOps[i];
    if (p.kind === 'upsert' && p.tx.id === id) pendingOps.splice(i, 1);
    if (p.kind === 'delete' && p.id === id && op.kind === 'delete') pendingOps.splice(i, 1);
  }
  pendingOps.push(op);
  setSyncPending(true);
};

async function send(op: PendingOp): Promise<void> {
  if (op.kind === 'delete') {
    try {
      await apiRequest(`/transactions/${encodeURIComponent(op.id)}`, { method: 'DELETE' });
    } catch (err) {
      // 404 = o servidor já não tinha o lançamento (ex.: criou e apagou offline) — estado final ok.
      if (!(err instanceof ApiError && err.status === 404)) throw err;
    }
  } else {
    await apiRequest('/transactions', { method: 'POST', body: JSON.stringify(op.tx) });
  }
}

let draining = false;
/** Drena a fila na ordem; para no primeiro erro (a próxima tentativa recomeça dali). */
async function drainQueue() {
  if (draining) return;
  draining = true;
  try {
    while (pendingOps.length && canSend()) {
      const op = pendingOps[0];
      try {
        await send(op);
        pendingOps.shift();
      } catch {
        break;
      }
    }
    setSyncPending(pendingOps.length > 0);
    if (!pendingOps.length) remoteSync = 'per-id';
  } finally {
    draining = false;
  }
}

const dispatch = (op: PendingOp) => {
  if (!canSend()) return;
  enqueue(op);
  // Em 'init' a operação fica na fila: o GET do loadTransactionsRemote precisa terminar primeiro.
  if (remoteSync !== 'init') void drainQueue();
};

export async function loadTransactionsRemote(user: AuthUser, profile: UserFinancialProfile): Promise<Transaction[]> {
  if (!canSend()) {
    remoteSync = 'off';
    pendingOps.length = 0;
    setSyncPending(false);
    return readLocal(user, profile);
  }
  try {
    // Sempre lê o servidor ANTES de qualquer gravação — a lista dele é a verdade.
    const res = await apiRequest<{ items: Transaction[] }>('/transactions');
    remoteSync = 'per-id';
    if (res.items.length) {
      writeJson(STORAGE_KEYS.transactions(user.id), res.items);
      void drainQueue();
      return res.items;
    }
    // Servidor vazio = primeira sincronização da conta: sobe a lista local (merge, nada é apagado).
    const local = readLocal(user, profile);
    if (local.length) {
      await apiRequest('/transactions', { method: 'PUT', body: JSON.stringify({ items: local }) });
    }
    void drainQueue();
    return local;
  } catch {
    remoteSync = 'off';
    setSyncPending(pendingOps.length > 0);
    return readLocal(user, profile);
  }
}

/** Cria um lançamento no servidor (upsert com o id do cliente — retry e "desfazer" seguros). */
export function pushRemoteTransaction(t: Transaction): void {
  dispatch({ kind: 'upsert', tx: t });
}

export function patchRemoteTransaction(t: Transaction): void {
  dispatch({ kind: 'upsert', tx: t });
}

export function removeRemoteTransaction(id: string): void {
  dispatch({ kind: 'delete', id });
}

/**
 * Salva o cache local. O espelho remoto é pontual (operações por id via dispatch):
 * nenhuma gravação em lote acontece aqui — a tela nunca sobrescreve o histórico do
 * servidor com uma lista velha ou vazia.
 */
export function saveTransactions(userId: string, items: Transaction[]) {
  writeJson(STORAGE_KEYS.transactions(userId), items);
}

/** Indica se há alterações ainda não sincronizadas (UI pode mostrar aviso). */
export const hasPendingSync = () => syncPending;

/** Tenta sincronizar agora (banner "tentar de novo" / evento 'online'). */
export function retrySyncNow(): void {
  if (!canSend() || remoteSync === 'init') return;
  void drainQueue();
}
