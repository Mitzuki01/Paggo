import { LuCalendar, LuCheck, LuIdCard, LuInfo, LuShield, LuUser } from 'react-icons/lu';
import { maskCpf, maskDate } from '../signupValidation';
import { legalHref } from '../../Legal/legalRoute';
import styles from '../AuthPage.module.css';
import s from '../SignupPage.module.css';
import type { FieldName, SignupFieldKit } from './signupTypes';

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
  return (
    <>
      {/* Nome completo */}
      <div className={styles.field}>
        <label htmlFor="signup-name">Nome completo</label>
        <div className={`${styles.inputBox} ${boxState('name', name)}`}>
          <LuUser size={20} aria-hidden="true" />
          <input
            id="signup-name"
            type="text"
            autoComplete="name"
            autoCapitalize="words"
            placeholder="Como está no seu documento"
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
            Nome e sobrenome, como no documento. Vamos te chamar pelo primeiro nome.
          </span>
        )}
      </div>

      <div className={s.row2}>
        {/* CPF */}
        <div className={styles.field}>
          <label htmlFor="signup-cpf">CPF</label>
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
                  Quer entrar?
                </button>
              </>
            ),
          ) ?? (
            <span id={describedBy('cpf')} className={s.hint}>
              <LuShield size={15} aria-hidden="true" />
              Confirma que a conta é sua. Fica guardado em segurança. Só você vê.
            </span>
          )}
        </div>

        {/* Data de nascimento */}
        <div className={styles.field}>
          <label htmlFor="signup-birth">Data de nascimento</label>
          <div className={`${styles.inputBox} ${boxState('birth', birth)}`}>
            <LuCalendar size={20} aria-hidden="true" />
            <input
              id="signup-birth"
              type="text"
              inputMode="numeric"
              autoComplete="bday"
              placeholder="dd/mm/aaaa"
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
              <LuInfo size={15} aria-hidden="true" />O Paggo é só para maiores de 18 anos.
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
            Li e aceito os{' '}
            <a href={legalHref('termos')}>
              Termos de Uso
            </a>{' '}
            e a{' '}
            <a href={legalHref('privacidade')}>
              Política de Privacidade
            </a>{' '}
            do Paggo.
          </span>
        </label>
        {renderError('terms')}
      </div>
    </>
  );
}
