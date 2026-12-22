import { LuCheck } from 'react-icons/lu';
import type { Prefs } from '../../../types/prefs';
import { AccessibilityBar } from '../AuthWidgets';
import logo from '../../../assets/images/paggo-logo.png';
import photo from '../../../assets/images/login-cofrinho.jpg';
import styles from '../AuthPage.module.css';
import s from '../SignupPage.module.css';
import { STEP_NAMES, type Step } from './signupTypes';

/** Painel roxo da esquerda do cadastro: título, etapas (1 e 2), foto do cofrinho e selos. */
export function SignupHero({
  step,
  prefs,
  onPrefsChange,
}: {
  step: Step;
  prefs: Prefs;
  onPrefsChange: (next: Partial<Prefs>) => void;
}) {
  return (
    <aside className={styles.hero}>
      <div className={styles.heroTop}>
        <img src={logo} alt="Paggo" className={styles.logo} />
        <AccessibilityBar variant="hero" prefs={prefs} onChange={onPrefsChange} />
      </div>

      <div className={styles.heroCopy}>
        <h1 className={styles.heroTitle}>
          Sua conta em
          <br />
          <span className={styles.heroTitleAccent}>2 passos simples.</span>
        </h1>
        <p className={styles.heroText}>Leva só 1 minuto. Depois, o Paggo monta com você um plano para o seu dinheiro.</p>
      </div>

      <ol className={s.steps} aria-label="Etapas do cadastro">
        {([1, 2] as Step[]).map((n) => {
          const state = n < step ? 'done' : n === step ? 'current' : 'todo';
          return (
            <li
              key={n}
              className={state === 'done' ? s.stepDone : state === 'current' ? s.stepCurrent : ''}
              aria-current={state === 'current' ? 'step' : undefined}
            >
              <b aria-hidden="true">{state === 'done' ? <LuCheck size={16} strokeWidth={3} /> : n}</b>
              <span>
                {STEP_NAMES[n]}
                <span className="sr-only">{state === 'done' ? ' (concluído)' : state === 'current' ? ' (passo atual)' : ''}</span>
              </span>
            </li>
          );
        })}
      </ol>

      <div className={`${styles.visual} ${s.visual}`} aria-hidden="true">
        <div className={styles.photoFrame}>
          <div className={`${styles.photo} ${s.photo}`}>
            <img src={photo} alt="" className={styles.photoImg} />
            <div className={`${styles.floatCard} ${s.cardDone}`}>
              <span className={styles.cardLabel}>Conta criada</span>
              <strong className={s.cardStrong}>
                <span className={s.cardCheck}>✓</span>Tudo certo!
              </strong>
            </div>
            <div className={`${styles.floatCard} ${s.cardPlan}`}>
              <span className={styles.cardLabel}>Seu plano</span>
              <strong className={s.cardStrong}>Pronto em 1 min</strong>
            </div>
          </div>
        </div>
      </div>

      <ul className={styles.heroBadges}>
        <li>
          <span aria-hidden="true">🔒</span> <strong>Dados protegidos</strong> pela LGPD
        </li>
        <li>
          <span aria-hidden="true">✅</span> <strong>Só maiores</strong> de 18 anos
        </li>
      </ul>
    </aside>
  );
}
