import React from 'react';
import { LuContrast, LuMoon } from 'react-icons/lu';
import { FONT_STEPS } from '../../constants/palettes';
import type { Prefs } from '../../types/prefs';
import { useT } from '../../i18n';
import { commonMsg as c } from '../../i18n/messages/common';
import styles from './AuthPage.module.css';

/** Logo do Google (cores oficiais), usada nos botões "Entrar/Cadastrar com Google". */
export const GoogleIcon = () => (
  <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

/** Barra de acessibilidade: A−, A+, alto contraste e modo escuro.
 *  (A troca de fonte, antigo botão "Aa", vai para a tela de Configurações.) */
export const AccessibilityBar: React.FC<{
  /** page/hero: posições do login e do cadastro · inline: sem regra de posição (ex.: Termos e Privacidade). */
  variant: 'page' | 'hero' | 'inline';
  prefs: Prefs;
  onChange: (next: Partial<Prefs>) => void;
}> = ({ variant, prefs, onChange }) => {
  const t = useT();
  return (
  <div
    className={`${styles.a11yBar} ${variant === 'hero' ? styles.a11yHero : variant === 'page' ? styles.a11yPage : ''}`}
    role="toolbar"
    aria-label={t(c.a11yToolbar)}
  >
    <button
      type="button"
      className={styles.a11yBtn}
      onClick={() => onChange({ fontStep: Math.max(0, prefs.fontStep - 1) })}
      disabled={prefs.fontStep === 0}
      aria-label={t(c.fontDown)}
      title={t(c.fontDownTitle)}
    >
      A−
    </button>
    <button
      type="button"
      className={styles.a11yBtn}
      onClick={() => onChange({ fontStep: Math.min(FONT_STEPS.length - 1, prefs.fontStep + 1) })}
      disabled={prefs.fontStep === FONT_STEPS.length - 1}
      aria-label={t(c.fontUp)}
      title={t(c.fontUpTitle)}
    >
      A+
    </button>
    <button
      type="button"
      className={`${styles.a11yBtn} ${prefs.contrast ? styles.a11yOn : ''}`}
      onClick={() => onChange({ contrast: !prefs.contrast })}
      aria-pressed={prefs.contrast}
      aria-label={t(c.contrast)}
      title={t(c.contrast)}
    >
      <LuContrast size={18} />
    </button>
    <button
      type="button"
      className={`${styles.a11yBtn} ${styles.a11yTheme} ${prefs.dark ? styles.a11yThemeOn : ''}`}
      onClick={() => onChange({ dark: !prefs.dark })}
      aria-pressed={prefs.dark}
      aria-label={t(c.darkMode)}
      title={t(c.darkMode)}
    >
      <LuMoon size={17} />
      <span className={styles.a11yThemeLabel}>{t(prefs.dark ? c.darkOn : c.dark)}</span>
    </button>
  </div>
  );
};
