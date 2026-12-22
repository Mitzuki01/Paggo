import { STORAGE_KEYS, readText, writeText } from './storage';

/** Idioma salvo no navegador ("pt" ou "en"), ou null se a pessoa ainda não escolheu. */
export function loadSavedLang(): string | null {
  return readText(STORAGE_KEYS.lang);
}

/** Guarda o idioma escolhido (falhar aqui não impede o uso do app). */
export function saveLang(lang: string) {
  writeText(STORAGE_KEYS.lang, lang);
}
