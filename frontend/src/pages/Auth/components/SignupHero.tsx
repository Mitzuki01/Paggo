import { LuCheck } from 'react-icons/lu';
import type { Prefs } from '../../../types/prefs';
import { AccessibilityBar } from '../AuthWidgets';
import logo from '../../../assets/images/paggo-logo.png';
import photo from '../../../assets/images/login-cofrinho.jpg';
import styles from '../AuthPage.module.css';
import s from '../SignupPage.module.css';
import { STEP_NAMES, type Step } from './signupTypes';
import { useT } from '../../../i18n';
import { Rich } from '../../../i18n/Rich';
import { loginMsg, signupMsg as m } from '../../../i18n/messages/auth';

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
  const t = useT();
  return (
    <aside className={styles.hero}>
      <div className={styles.heroTop}>
        <img src={logo} alt="Paggo" className={styles.logo} />
        <AccessibilityBar variant="hero" prefs={prefs} onChange={onPrefsChange} />
      </div>

      <div className={styles.heroCopy}>
        <h1 className={styles.heroTitle}>
          {t(m.heroLine1)}
          <br />
          <span className={styles.heroTitleAccent}>{t(m.heroLine2)}</span>
        </h1>
        <p className={styles.heroText}>{t(m.heroText)}</p>
      </div>

      <ol className={s.steps} aria-label={t(m.stepsLabel)}>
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
                {t(STEP_NAMES[n])}
                <span className="sr-only">{state === 'done' ? t(m.stepDone) : state === 'current' ? t(m.stepCurrent) : ''}</span>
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
              <span className={styles.cardLabel}>{t(m.cardCreated)}</span>
              <strong className={s.cardStrong}>
                <span className={s.cardCheck}>✓</span>{t(m.cardAllSet)}
              </strong>
            </div>
            <div className={`${styles.floatCard} ${s.cardPlan}`}>
              <span className={styles.cardLabel}>{t(m.cardPlan)}</span>
              <strong className={s.cardStrong}>{t(m.cardPlanReady)}</strong>
            </div>
          </div>
        </div>
      </div>

      <ul className={styles.heroBadges}>
        <li>
          <span aria-hidden="true">🔒</span> <Rich msg={loginMsg.badgeData} tags={{ b: (x) => <strong>{x}</strong> }} />
        </li>
        <li>
          <span aria-hidden="true">✅</span> <Rich msg={m.badgeAdults} tags={{ b: (x) => <strong>{x}</strong> }} />
        </li>
      </ul>
    </aside>
  );
}
