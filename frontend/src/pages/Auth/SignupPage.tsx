import React, { useEffect, useRef, useState } from 'react';
import { LuArrowLeft, LuArrowRight, LuCircleAlert, LuInfo, LuLoader, LuMail, LuShield } from 'react-icons/lu';
import { useAuth } from '../../context/AuthContext';
import { isGoogleConfigured, isGoogleMockEnabled, signInWithGoogle, type GoogleProfile } from './googleAuth';
import { pageClassName } from './authPrefs';
import { FONT_STEPS } from '../../constants/palettes';
import { isValidEmail } from '../../utils/validation';
import type { Prefs } from '../../types/prefs';
import { AccessibilityBar, GoogleIcon } from './AuthWidgets';
import {
  isPasswordValid,
  normalizeName,
  onlyDigits,
  birthDateToIso,
  validateBirthDate,
  validateCpf,
  validateFullName,
} from './signupValidation';
import styles from './AuthPage.module.css';
import s from './SignupPage.module.css';
import { legalHref } from '../Legal/legalRoute';
import { STEP_NAMES, type FieldName, type SignupFieldKit, type Step } from './components/signupTypes';
import { SignupHero } from './components/SignupHero';
import { PasswordFields } from './components/PasswordFields';
import { AboutFields } from './components/AboutFields';
import { useT } from '../../i18n';
import { Rich } from '../../i18n/Rich';
import { LanguageLinks } from '../../components/ui/LanguageLinks';
import { commonMsg as c } from '../../i18n/messages/common';
import { loginMsg, signupMsg as m, validationMsg as v } from '../../i18n/messages/auth';


interface SignupPageProps {
  prefs: Prefs;
  onPrefsChange: (next: Partial<Prefs>) => void;
  /** Volta para o login. Recebe o e-mail quando a pessoa já tem conta. */
  onGoToLogin: (email?: string) => void;
  /** Quando a pessoa tentou "Entrar com Google" sem ter conta: o cadastro abre no passo 2. */
  googleProfile?: GoogleProfile | null;
}

/**
 * Tela de cadastro em 2 passos (design aprovado em design/cadastro/).
 *  - Passo 1 "Sua conta": Google ou e-mail + senha.
 *  - Passo 2 "Sobre você": nome completo, CPF, data de nascimento (18+) e aceite dos termos.
 * A escolha do tamanho da letra fica no onboarding (e na barra de acessibilidade, no topo).
 * A renda não é pedida aqui: ela fica no onboarding financeiro, que abre logo depois.
 */
export const SignupPage: React.FC<SignupPageProps> = ({ prefs, onPrefsChange, onGoToLogin, googleProfile }) => {
  const { register, loginWithGoogle } = useAuth();
  const t = useT();

  const [step, setStep] = useState<Step>(googleProfile ? 2 : 1);
  const [google, setGoogle] = useState<GoogleProfile | null>(googleProfile ?? null);

  // Passo 1
  const [email, setEmail] = useState(googleProfile?.email ?? '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  // Passo 2
  const [name, setName] = useState(googleProfile?.name ?? '');
  const [cpf, setCpf] = useState('');
  const [birth, setBirth] = useState('');
  const [terms, setTerms] = useState(false);

  // Erros aparecem quando a pessoa sai do campo ou tenta avançar
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  const [serverError, setServerError] = useState<Partial<Record<FieldName, string>>>({});
  const [alert, setAlert] = useState<{ type: 'error' | 'info'; text: string } | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const titleRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  // Ao trocar de passo, leva o foco ao título (leitor de tela anuncia o novo passo)
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    titleRef.current?.focus();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [step]);

  /* ----------------------------- Validação ----------------------------- */

  const cleanEmail = email.trim().toLowerCase();

  const errors: Record<FieldName, string | null> = {
    email: !cleanEmail
      ? t(v.emailEmpty)
      : !isValidEmail(cleanEmail)
        ? t(v.emailInvalid)
        : (serverError.email ?? null),
    password: !password
      ? t(v.passwordEmpty)
      : !isPasswordValid(password)
        ? t(v.passwordWeak)
        : null,
    confirm: !confirm ? t(v.confirmEmpty) : confirm !== password ? t(v.confirmDiff) : null,
    name: validateFullName(name),
    cpf: validateCpf(cpf) ?? serverError.cpf ?? null,
    birth: validateBirthDate(birth),
    terms: terms ? null : t(v.termsMissing),
  };

  const STEP_FIELDS: Record<Step, FieldName[]> = {
    1: ['email', 'password', 'confirm'],
    2: ['name', 'cpf', 'birth', 'terms'],
  };

  const showError = (f: FieldName) => (touched[f] ? errors[f] : null);
  const boxState = (f: FieldName, value: string) =>
    showError(f) ? s.bad : value && !errors[f] ? s.ok : '';
  const touch = (f: FieldName) => setTouched((t) => ({ ...t, [f]: true }));

  const focusFirstInvalid = (fields: FieldName[]) => {
    const first = fields.find((f) => errors[f]);
    if (first) document.getElementById(`signup-${first}`)?.focus();
  };

  /* ------------------------------- Ações ------------------------------- */

  const handleGoogle = async () => {
    setAlert(null);
    if (!isGoogleConfigured() && !isGoogleMockEnabled()) {
      setAlert({
        type: 'info',
        text: 'O cadastro com Google ainda não foi configurado neste ambiente. Use seu e-mail e uma senha.',
      });
      return;
    }
    setGoogleLoading(true);
    try {
      const result = await signInWithGoogle();
      const outcome = await loginWithGoogle(
        result.idToken
          ? { idToken: result.idToken }
          : { mockProfile: { name: result.profile!.name, email: result.profile!.email } },
      );
      if (outcome.status === 'logged_in') return;
      setGoogle(outcome.profile);
      setEmail(outcome.profile.email);
      setName((current) => current || outcome.profile.name);
      setStep(2);
    } catch (e) {
      setAlert({ type: 'error', text: e instanceof Error ? e.message : 'Não foi possível usar o Google agora.' });
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);
    setTouched((t) => ({ ...t, email: true, password: true, confirm: true }));

    if (STEP_FIELDS[1].some((f) => errors[f])) {
      focusFirstInvalid(STEP_FIELDS[1]);
      return;
    }
    // Não pergunta ao servidor se o e-mail já tem conta (isso deixava descobrir quem usa o Paggo).
    // Se já tiver, o aviso vem no fim do cadastro, sem dizer se foi o e-mail ou o CPF.
    setStep(2);
  };

  const handleStep2 = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);
    setTouched((t) => ({ ...t, name: true, cpf: true, birth: true, terms: true }));

    if (STEP_FIELDS[2].some((f) => errors[f])) {
      focusFirstInvalid(STEP_FIELDS[2]);
      return;
    }
    const cpfDigits = onlyDigits(cpf);
    setSubmitting(true);
    try {
      await register(normalizeName(name), google?.email ?? cleanEmail, google ? '' : password, {
        cpf: cpfDigits,
        birthDate: birthDateToIso(birth),
        termsAcceptedAt: new Date().toISOString(),
        provider: google ? 'google' : 'email',
        signupToken: google?.signupToken,
      });
    } catch (err) {
      setAlert({
        type: 'error',
        text: err instanceof Error ? err.message : t(m.createFailed),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleBack = () => {
    setAlert(null);
    if (google) {
      // Quem veio pelo Google volta para escolher outra forma de cadastro
      setGoogle(null);
      setEmail('');
    }
    setStep(1);
  };

  /* ------------------------------- Render ------------------------------ */

  const renderError = (f: FieldName, extra?: React.ReactNode) =>
    showError(f) ? (
      <span id={`signup-${f}-msg`} className={s.err} role="alert">
        <LuCircleAlert size={16} aria-hidden="true" />
        <span>
          {errors[f]}
          {extra}
        </span>
      </span>
    ) : null;

  const describedBy = (f: FieldName) => `signup-${f}-msg`;
  const kit: SignupFieldKit = { touch, showError, boxState, renderError, describedBy };

  return (
    <div
      className={pageClassName(prefs, [s.signup, prefs.dark ? s.dark : '', prefs.contrast ? s.highContrast : ''].join(' '))}
      style={{ '--fs': FONT_STEPS[prefs.fontStep] } as React.CSSProperties}
    >
      {/* ------------------------- Painel da marca ------------------------- */}
      <SignupHero step={step} prefs={prefs} onPrefsChange={onPrefsChange} />

      {/* ---------------------------- Formulário --------------------------- */}
      <main className={styles.formSide}>
        <AccessibilityBar variant="page" prefs={prefs} onChange={onPrefsChange} />

        <div className={`${styles.formWrap} ${s.formWrap}`}>
          <div className={s.progress}>
            <span className={s.progressLabel}>
              <Rich msg={m.progress} vars={{ step, name: t(STEP_NAMES[step]) }} tags={{ b: (x) => <b>{x}</b> }} />
            </span>
            <div className={s.bars} aria-hidden="true">
              <i className={s.barOn} />
              <i className={step === 2 ? s.barOn : ''} />
            </div>
          </div>

          <h2 className={styles.title} ref={titleRef} tabIndex={-1}>
            {t(step === 1 ? m.title1 : m.title2)}
          </h2>
          <p className={styles.subtitle}>
            {t(step === 1 ? m.subtitle1 : m.subtitle2)}
          </p>

          {alert && (
            <div
              className={`${alert.type === 'error' ? styles.alertError : styles.alertInfo} ${s.alert}`}
              role={alert.type === 'error' ? 'alert' : 'status'}
            >
              {alert.type === 'error' ? <LuCircleAlert size={18} /> : <LuInfo size={18} />}
              <span>{alert.text}</span>
            </div>
          )}

          {step === 1 ? (
            <>
              <button
                type="button"
                className={styles.googleBtn}
                onClick={handleGoogle}
                disabled={googleLoading}
                aria-busy={googleLoading}
              >
                {googleLoading ? <LuLoader className={styles.spin} size={20} /> : <GoogleIcon />}
                {t(m.google)}
              </button>

              <div className={styles.divider}>
                <span>{t(m.orEmail)}</span>
              </div>

              <form onSubmit={handleStep1} noValidate className={styles.form}>
                {/* E-mail */}
                <div className={styles.field}>
                  <label htmlFor="signup-email">{t(loginMsg.email)}</label>
                  <div className={`${styles.inputBox} ${boxState('email', email)}`}>
                    <LuMail size={20} aria-hidden="true" />
                    <input
                      id="signup-email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      placeholder={t(loginMsg.emailPlaceholder)}
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setServerError((se) => ({ ...se, email: undefined }));
                      }}
                      onBlur={() => email && touch('email')}
                      aria-invalid={!!showError('email')}
                      aria-describedby={describedBy('email')}
                    />
                  </div>
                  {renderError(
                    'email',
                    serverError.email && (
                      <>
                        {' '}
                        <button type="button" className={styles.linkBtn} onClick={() => onGoToLogin(cleanEmail)}>
                          {t(m.emailTakenLogin)}
                        </button>
                      </>
                    ),
                  ) ?? (
                    <span id={describedBy('email')} className={s.hint}>
                      <LuInfo size={15} aria-hidden="true" />
                      {t(m.emailHint)}
                    </span>
                  )}
                </div>

                <PasswordFields
                  password={password}
                  setPassword={setPassword}
                  confirm={confirm}
                  setConfirm={setConfirm}
                  showPassword={showPassword}
                  setShowPassword={setShowPassword}
                  showConfirm={showConfirm}
                  setShowConfirm={setShowConfirm}
                  kit={kit}
                />

                <button type="submit" className={styles.submitBtn} disabled={submitting}>
                  {submitting ? <LuLoader className={styles.spin} size={20} /> : null}
                  {t(m.continue)} <LuArrowRight size={20} aria-hidden="true" />
                </button>
              </form>

              <p className={styles.switchText}>
                {t(m.haveAccount)}{' '}
                <button type="button" className={styles.linkBtn} onClick={() => onGoToLogin()}>
                  {t(m.login)}
                </button>
              </p>
            </>
          ) : (
            <form onSubmit={handleStep2} noValidate className={`${styles.form} ${s.form2}`}>
              {google && (
                <div className={s.googleChip}>
                  <GoogleIcon />
                  <span>
                    <Rich msg={m.googleAccount} vars={{ email: google.email }} tags={{ b: (x) => <b>{x}</b> }} />
                  </span>
                </div>
              )}

              <AboutFields
                name={name}
                setName={setName}
                cpf={cpf}
                setCpf={setCpf}
                birth={birth}
                setBirth={setBirth}
                terms={terms}
                setTerms={setTerms}
                serverError={serverError}
                clearServerError={(f) => setServerError((se) => ({ ...se, [f]: undefined }))}
                onGoToLogin={() => onGoToLogin()}
                kit={kit}
              />

              <div className={s.buttons}>
                <button type="button" className={s.backBtn} onClick={handleBack}>
                  <LuArrowLeft size={18} aria-hidden="true" /> {t(m.back)}
                </button>
                <button type="submit" className={`${styles.submitBtn} ${s.createBtn}`} disabled={submitting}>
                  {submitting ? <LuLoader className={styles.spin} size={20} /> : null}
                  {t(m.create)} <LuArrowRight size={20} aria-hidden="true" />
                </button>
              </div>
            </form>
          )}
        </div>

        <footer className={styles.footer}>
          <LuShield size={15} aria-hidden="true" />
          <span>{t(c.secure)}</span>
          <span aria-hidden="true">·</span>
          <a href={legalHref('termos')}>{t(c.terms)}</a>
          <span aria-hidden="true">·</span>
          <a href={legalHref('privacidade')}>{t(c.privacy)}</a>
          <LanguageLinks className={styles.footerLang} />
        </footer>
      </main>
    </div>
  );
};
