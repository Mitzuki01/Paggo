/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';
import { activeProfile } from '../data/defaultFinancialProfile';
import type { Transaction, TransactionInput } from '../types/transactions';
import { newId } from '../data/transactionSeed';
import {
  hasPendingSync,
  loadTransactions,
  loadTransactionsRemote,
  onSyncPending,
  patchRemoteTransaction,
  pushRemoteTransaction,
  removeRemoteTransaction,
  retrySyncNow,
  saveTransactions,
} from '../services/transactionsService';
import { readAuthToken } from '../services/apiClient';

interface TransactionsContextType {
  transactions: Transaction[];
  addTransaction: (input: TransactionInput) => Transaction;
  updateTransaction: (id: string, input: TransactionInput) => void;
  removeTransaction: (id: string) => void;
  /** Coloca de volta uma transação excluída (botão "Desfazer"). */
  restoreTransaction: (t: Transaction) => void;
  /** Recarrega a lista do servidor (usado depois de importar extrato). */
  refreshRemote: () => void;
  /** Há alterações que ainda não subiram para o servidor (falha de rede/API). */
  syncPending: boolean;
  /** Tenta sincronizar de novo agora (banner de aviso / volta da rede). */
  retrySync: () => void;
}

const TransactionsContext = createContext<TransactionsContextType | undefined>(undefined);

/**
 * Estado das transações da pessoa logada (adicionar, editar, excluir, desfazer).
 * Ler e gravar fica em services/transactionsService.ts; os dados de exemplo, em data/transactionSeed.ts.
 */
export const TransactionsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const userId = user?.id ?? 'visitante';
  const profile = activeProfile(user);

  const [state, setState] = useState(() => ({ userId, items: user ? loadTransactions(user, profile) : [] }));

  // Trocou de conta sem desmontar a tela: carrega as transações da conta nova
  let items = state.items;
  if (state.userId !== userId) {
    items = user ? loadTransactions(user, profile) : [];
    setState({ userId, items });
  }

  // Sincronização com a API: com sessão ativa, a lista do servidor substitui o cache local
  // (mas só se a pessoa não lançou nada enquanto a resposta chegava — s.items !== captured).
  useEffect(() => {
    if (!user || !readAuthToken()) return;
    let cancelled = false;
    const captured = items;
    void loadTransactionsRemote(user, profile).then((remote) => {
      if (cancelled) return;
      setState((s) => (s.userId === userId && s.items === captured ? { ...s, items: remote } : s));
    });
    return () => {
      cancelled = true;
    };
    // Só roda ao trocar de conta: `user`/`profile` mudam de identidade a cada save de perfil
    // e a resposta é idempotente (PUT devolve a mesma lista).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    if (!user) return;
    saveTransactions(state.userId, state.items);
  }, [state, user]);

  const setItems = useCallback(
    (fn: (prev: Transaction[]) => Transaction[]) => setState((s) => ({ ...s, items: fn(s.items) })),
    [],
  );

  const addTransaction = useCallback(
    (input: TransactionInput) => {
      const t = { ...input, id: newId() };
      setItems((prev) => [t, ...prev]);
      pushRemoteTransaction(t);
      return t;
    },
    [setItems],
  );

  const updateTransaction = useCallback(
    (id: string, input: TransactionInput) => {
      // Preserva originId/externalId: sem eles a próxima sincronização em lote
      // transformaria a cópia recorrente em lançamento comum e duplicaria o mês.
      setItems((prev) =>
        prev.map((t) => (t.id === id ? { ...input, id, originId: t.originId, externalId: t.externalId } : t)),
      );
      const existing = items.find((t) => t.id === id);
      patchRemoteTransaction({ ...input, id, originId: existing?.originId, externalId: existing?.externalId });
    },
    [setItems, items],
  );

  const removeTransaction = useCallback(
    (id: string) => {
      setItems((prev) => prev.filter((t) => t.id !== id));
      removeRemoteTransaction(id);
    },
    [setItems],
  );

  const restoreTransaction = useCallback(
    (t: Transaction) => {
      setItems((prev) => (prev.some((p) => p.id === t.id) ? prev : [t, ...prev]));
      pushRemoteTransaction(t);
    },
    [setItems],
  );

  // Aviso de sync pendente: o service avisa quando uma gravação falha/recupera.
  const [syncPending, setSyncPending] = useState(hasPendingSync());
  useEffect(() => {
    const off = onSyncPending(setSyncPending);
    return () => {
      off();
    };
  }, []);

  const retrySync = useCallback(() => {
    retrySyncNow();
  }, []);

  const refreshRemote = useCallback(() => {
    if (!user || !readAuthToken()) return;
    void loadTransactionsRemote(user, profile).then((remote) => {
      setState((s) => ({ ...s, items: remote }));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const value = useMemo(
    () => ({
      transactions: items, addTransaction, updateTransaction, removeTransaction,
      restoreTransaction, refreshRemote, syncPending, retrySync,
    }),
    [items, addTransaction, updateTransaction, removeTransaction, restoreTransaction, refreshRemote, syncPending, retrySync],
  );

  return <TransactionsContext.Provider value={value}>{children}</TransactionsContext.Provider>;
};

export function useTransactions() {
  const context = useContext(TransactionsContext);
  if (!context) {
    throw new Error('useTransactions deve ser usado dentro de um TransactionsProvider');
  }
  return context;
}
