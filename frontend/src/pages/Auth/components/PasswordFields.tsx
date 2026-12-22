import type React from 'react';
import { LuCheck, LuEye, LuEyeOff, LuInfo, LuLock } from 'react-icons/lu';
import { PASSWORD_RULES, passwordStrength } from '../signupValidation';
import styles from '../AuthPage.module.css';
import s from '../SignupPage.module.css';
import type { SignupFieldKit } from './signupTypes';
import { useT } from '../../../i18n';
import { commonMsg as c } from '../../../i18n/messages/common';
import { signupMsg as m } from '../../../i18n/messages/auth';

/** Passo 1 do cadastro: "Crie uma senha" (com a força e as regras) e "Repita a senha". */
export function PasswordFields({
  password,
  setPassword,
  confirm,
  setConfirm,
  showPassword,
  setShowPassword,
  showConfirm,
  setShowConfirm,
  kit,
}: {
  password: string;
  setPassword: (v: string) => void;
  confirm: string;
  setConfirm: (v: string) => void;
  /** "Mostrar senha": fica no SignupPage para continuar igual ao voltar do passo 2. */
  showPassword: boolean;
  setShowPassword: React.Dispatch<React.SetStateAction<boolean>>;
  showConfirm: boolean;
  setShowConfirm: React.Dispatch<React.SetStateAction<boolean>>;
  kit: SignupFieldKit;
}) {
  const { touch, showError, boxState, renderError, describedBy } = kit;
  const t = useT();
  const strength = passwordStrength(password);
  return (
    <>
      {/* Senha */}
      <div className={styles.field}>
        <label htmlFor="signup-password">{t(m.passwordLabel)}</label>
        <div className={`${styles.inputBox} ${boxState('password', password)}`}>
          <LuLock size={20} aria-hidden="true" />
          <input
            id="signup-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder={t(m.passwordPlaceholder)}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onBlur={() => password && touch('password')}
            aria-invalid={!!showError('password')}
            aria-describedby="signup-password-rules signup-password-msg"
          />
          <button
            type="button"
            className={styles.eyeBtn}
            onClick={() => setShowPassword((v) => !v)}
            aria-label={t(showPassword ? c.hidePassword : c.showPassword)}
            aria-pressed={showPassword}
          >
            {showPassword ? <LuEyeOff size={20} /> : <LuEye size={20} />}
          </button>
        </div>

        {password && (
          <>
            <div className={`${s.meter} ${s[`meter_${strength.tone}`]}`} aria-hidden="true">
              {[1, 2, 3, 4].map((i) => (
                <i key={i} className={i <= strength.level ? s.meterOn : ''} />
              ))}
            </div>
            <div className={s.meterLabel} aria-live="polite">
              <span>{t(m.strength)}</span>
              <b className={s[`tone_${strength.tone}`]}>{strength.label}</b>
            </div>
          </>
        )}

        <ul id="signup-password-rules" className={s.rules} aria-label={t(m.rulesLabel)}>
          {PASSWORD_RULES.map((rule) => {
            const ok = rule.test(password);
            return (
              <li key={rule.id} className={ok ? s.ruleOk : ''}>
                <span className={s.ruleDot} aria-hidden="true">
                  {ok && <LuCheck size={11} strokeWidth={3.5} />}
                </span>
                {t(rule.label)}
                <span className="sr-only">{t(ok ? m.ruleDone : m.ruleMissing)}</span>
              </li>
            );
          })}
        </ul>
        {renderError('password')}
      </div>

      {/* Repetir senha */}
      <div className={styles.field}>
        <label htmlFor="signup-confirm">{t(m.confirmLabel)}</label>
        <div className={`${styles.inputBox} ${boxState('confirm', confirm)}`}>
          <LuLock size={20} aria-hidden="true" />
          <input
            id="signup-confirm"
            type={showConfirm ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder={t(m.confirmPlaceholder)}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            onBlur={() => confirm && touch('confirm')}
            aria-invalid={!!showError('confirm')}
            aria-describedby={describedBy('confirm')}
          />
          <button
            type="button"
            className={styles.eyeBtn}
            onClick={() => setShowConfirm((v) => !v)}
            aria-label={t(showConfirm ? m.hideConfirm : m.showConfirm)}
            aria-pressed={showConfirm}
          >
            {showConfirm ? <LuEyeOff size={20} /> : <LuEye size={20} />}
          </button>
        </div>
        {renderError('confirm') ??
          (confirm && confirm === password ? (
            <span id={describedBy('confirm')} className={s.okMsg}>
              <LuCheck size={15} aria-hidden="true" /> {t(m.confirmOk)}
            </span>
          ) : (
            <span id={describedBy('confirm')} className={s.hint}>
              <LuInfo size={15} aria-hidden="true" />
              {t(m.confirmHint)}
            </span>
          ))}
      </div>
    </>
  );
}
