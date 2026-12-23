import { useCallback, useSyncExternalStore } from 'react';
import { loadSavedLang, saveLang } from '../services/langService';

/**
 * Tradução do Paggo (#17): português (padrão) e inglês.
 *
 * Cada texto é um objeto com as duas línguas lado a lado, e o TypeScript não deixa faltar nenhuma:
 *
 * @example
 * // src/i18n/messages/auth.ts
 * export const authMsg = { title: { pt: 'Entrar', en: 'Sign in' } } satisfies Messages;
 *
 * // na tela
 * const t = useT();
 * <h1>{t(authMsg.title)}</h1>
 * t({ pt: 'Olá, {nome}!', en: 'Hi, {nome}!' }, { nome: 'Júlia' })
 *
 * Fora do React (serviços, validação): `tr(msg)`.
 */

/** Idiomas do app. O primeiro é o padrão. */
export const LANGUAGES = [
  // name: na lista de Configurações · label: no rodapé das telas de entrada (cada um na própria língua)
  { id: 'pt', html: 'pt-BR', name: 'Português (Brasil)', label: 'Português' },
  { id: 'en', html: 'en', name: 'English', label: 'English' },
] as const;

export type Lang = (typeof LANGUAGES)[number]['id'];

/** Um texto nas duas línguas. */
export interface Msg {
  pt: string;
  en: string;
}

/** Conjunto de textos de uma área (use com `satisfies Messages`). */
export type Messages = Record<string, Msg>;

/** Valores que entram no lugar de {nome} no texto. */
export type MsgVars = Record<string, string | number>;

const isLang = (value: unknown): value is Lang => LANGUAGES.some((l) => l.id === value);

// Por enquanto o padrão é sempre português: o app ainda está sendo traduzido por partes.
// Quando todas as telas estiverem em inglês, dá para seguir o idioma do navegador aqui.
let current: Lang = (() => {
  const saved = loadSavedLang();
  return isLang(saved) ? saved : 'pt';
})();

const listeners = new Set<() => void>();

/** Marca o idioma no <html lang>: leitor de tela pronuncia certo e o navegador não oferece "traduzir". */
function applyHtmlLang() {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = LANGUAGES.find((l) => l.id === current)?.html ?? 'pt-BR';
}

/** Chamado uma vez ao abrir o app (main.tsx). */
export function initLang() {
  applyHtmlLang();
}

export function getLang(): Lang {
  return current;
}

/** Troca o idioma do app inteiro na hora e guarda a escolha. */
export function setLang(next: Lang) {
  if (next === current || !isLang(next)) return;
  current = next;
  saveLang(next);
  applyHtmlLang();
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

/** Idioma atual como estado de React: a tela se redesenha quando ele muda. */
export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang, getLang);
}

/** Troca {nome} pelos valores informados. */
function fill(text: string, vars?: MsgVars) {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, key: string) => (key in vars ? String(vars[key]) : whole));
}

/** Texto no idioma atual, fora do React (serviços, mensagens de validação). */
export function tr(msg: Msg, vars?: MsgVars, lang: Lang = current): string {
  return fill(msg[lang] ?? msg.pt, vars);
}

/** `t(msg, vars?)` no idioma atual; a tela acompanha a troca de idioma. */
export function useT() {
  const lang = useLang();
  return useCallback((msg: Msg, vars?: MsgVars) => tr(msg, vars, lang), [lang]);
}
