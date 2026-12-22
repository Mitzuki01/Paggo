import { LuGlobe } from 'react-icons/lu';
import { LANGUAGES, setLang, useLang, useT } from '../../i18n';
import { commonMsg } from '../../i18n/messages/common';
import styles from './LanguageLinks.module.css';

/**
 * "🌐 Português · English" no rodapé das telas de entrada (#17, opção B).
 * Cada nome aparece na própria língua, para quem não lê a outra achar a sua.
 * Depois do login, o idioma fica em Configurações.
 */
export function LanguageLinks({ className = '' }: { className?: string }) {
  const t = useT();
  const lang = useLang();
  return (
    <span className={`${styles.wrap} ${className}`} role="group" aria-label={t(commonMsg.language)}>
      <LuGlobe size={15} aria-hidden="true" className={styles.icon} />
      {LANGUAGES.map((l, i) => (
        <span key={l.id} className={styles.item}>
          {i > 0 && (
            <span aria-hidden="true" className={styles.dot}>
              ·
            </span>
          )}
          <button
            type="button"
            lang={l.html}
            className={l.id === lang ? styles.on : styles.link}
            aria-pressed={l.id === lang}
            onClick={() => setLang(l.id)}
          >
            {l.label}
          </button>
        </span>
      ))}
    </span>
  );
}
