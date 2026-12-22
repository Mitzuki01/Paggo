import { LuCalendar, LuCheck, LuIdCard, LuInfo, LuShield, LuUser } from 'react-icons/lu';
import { maskCpf, maskDate } from '../signupValidation';
import { legalHref } from '../../Legal/legalRoute';
import styles from '../AuthPage.module.css';
import s from '../SignupPage.module.css';
import type { FieldName, SignupFieldKit } from './signupTypes';
import { useT } from '../../../i18n';
import { Rich } from '../../../i18n/Rich';
import { signupMsg as m } from '../../../i18n/messages/auth';

/** Passo 2 do cadastro: nome completo, CPF, data de nascimento e o aceite dos termos. */
export function AboutFields({
  name,
  setName,
  cpf,
  setCpf,
  birth,
  setBirth,
  terms,
  setTerms,
  serverError,
  clearServerError,
  onGoToLogin,
  kit,
}: {
  name: string;
  setName: (v: string) => void;
  cpf: string;
  setCpf: (v: string) => void;
  birth: string;
  setBirth: (v: string) => void;
  terms: boolean;
  setTerms: (v: boolean) => void;
  /** Erros que vieram do servidor (por exemplo, CPF já cadastrado). */
  serverError: Partial<Record<FieldName, string>>;
  clearServerError: (f: FieldName) => void;
  onGoToLogin: () => void;
  kit: SignupFieldKit;
}) {
  const { touch, showError, boxState, renderError, describedBy } = kit;
  const t = useT();
  return (
    <>
      {/* Nome completo */}
      <div className={styles.field}>
        <label htmlFor="signup-name">{t(m.nameLabel)}</label>
        <div className={`${styles.inputBox} ${boxState('name', name)}`}>
          <LuUser size={20} aria-hidden="true" />
          <input
            id="signup-name"
            type="text"
            autoComplete="name"
            autoCapitalize="words"
            placeholder={t(m.namePlaceholder)}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => name && touch('name')}
            aria-invalid={!!showError('name')}
            aria-describedby={describedBy('name')}
          />
        </div>
        {renderError('name') ?? (
          <span id={describedBy('name')} className={s.hint}>
            <LuInfo size={15} aria-hidden="true" />
            {t(m.nameHint)}
          </span>
        )}
      </div>

      <div className={s.row2}>
        {/* CPF */}
        <div className={styles.field}>
          <label htmlFor="signup-cpf">{t(m.cpfLabel)}</label>
          <div className={`${styles.inputBox} ${boxState('cpf', cpf)}`}>
            <LuIdCard size={20} aria-hidden="true" />
            <input
              id="signup-cpf"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="000.000.000-00"
              maxLength={14}
              value={cpf}
              onChange={(e) => {
                setCpf(maskCpf(e.target.value));
                clearServerError('cpf');
              }}
              onBlur={() => cpf && touch('cpf')}
              aria-invalid={!!showError('cpf')}
              aria-describedby={describedBy('cpf')}
            />
          </div>
          {renderError(
            'cpf',
            serverError.cpf && (
              <>
                {' '}
                <button type="button" className={styles.linkBtn} onClick={() => onGoToLogin()}>
                  {t(m.cpfTakenLogin)}
                </button>
              </>
            ),
          ) ?? (
            <span id={describedBy('cpf')} className={s.hint}>
              <LuShield size={15} aria-hidden="true" />
              {t(m.cpfHint)}
            </span>
          )}
        </div>

        {/* Data de nascimento */}
        <div className={styles.field}>
          <label htmlFor="signup-birth">{t(m.birthLabel)}</label>
          <div className={`${styles.inputBox} ${boxState('birth', birth)}`}>
            <LuCalendar size={20} aria-hidden="true" />
            <input
              id="signup-birth"
              type="text"
              inputMode="numeric"
              autoComplete="bday"
              placeholder={t(m.birthPlaceholder)}
              maxLength={10}
              value={birth}
              onChange={(e) => setBirth(maskDate(e.target.value))}
              onBlur={() => birth && touch('birth')}
              aria-invalid={!!showError('birth')}
              aria-describedby={describedBy('birth')}
            />
          </div>
          {renderError('birth') ?? (
            <span id={describedBy('birth')} className={s.hint}>
              <LuInfo size={15} aria-hidden="true" />
              {t(m.birthHint)}
            </span>
          )}
        </div>
      </div>

      {/* Termos */}
      <div className={styles.field}>
        <label className={`${s.terms} ${showError('terms') ? s.termsBad : ''}`}>
          <input
            id="signup-terms"
            type="checkbox"
            checked={terms}
            onChange={(e) => {
              setTerms(e.target.checked);
              touch('terms');
            }}
            aria-invalid={!!showError('terms')}
            aria-describedby={describedBy('terms')}
          />
          <span className={s.termsBox} aria-hidden="true">
            <LuCheck size={16} strokeWidth={3} />
          </span>
          <span>
            <Rich
              msg={m.terms}
              tags={{
                terms: (x) => <a href={legalHref('termos')}>{x}</a>,
                privacy: (x) => <a href={legalHref('privacidade')}>{x}</a>,
              }}
            />
          </span>
        </label>
        {renderError('terms')}
      </div>
    </>
  );
}
