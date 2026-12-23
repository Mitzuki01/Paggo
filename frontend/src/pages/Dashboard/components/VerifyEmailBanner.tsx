import { useEffect, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import { isDemoSession } from '../../../services/apiClient';
import { sendEmailVerificationRemote, verifyEmailRemote } from '../../../services/authService';
import styles from '../Dashboard.module.css';

/** Aviso suave "Confirme seu e-mail" para contas criadas por e-mail ainda não confirmadas. */
export function VerifyEmailBanner() {
  const { user } = useAuth();
  // Banner suave de confirmação de e-mail (contas criadas por e-mail não verificadas)
  const [verifyState, setVerifyState] = useState<'idle' | 'sent' | 'done'>('idle');

  // Chegou pelo link do e-mail antes de logar (?verify=): o AuthPage guardou o
  // ticket e aqui, já autenticado, concluímos a confirmação.
  useEffect(() => {
    const pending = sessionStorage.getItem('paggo:pending-verify');
    if (!pending) return;
    sessionStorage.removeItem('paggo:pending-verify');
    void verifyEmailRemote(pending)
      .then(() => setVerifyState('done'))
      .catch(() => {});
  }, []);
  const verifyEmail = async () => {
    try {
      const token = await sendEmailVerificationRemote();
      setVerifyState('sent');
      // Dev/teste: o ticket volta no corpo e confirmamos na hora; em produção
      // o link chega por e-mail e a verificação acontece ao clicar.
      if (token) {
        await verifyEmailRemote(token);
        setVerifyState('done');
      }
    } catch {
      /* banner some no próximo carregamento se a API falhar */
    }
  };

  if (!(user && !isDemoSession() && user.provider === 'email' && user.emailVerified === false && verifyState !== 'done')) {
    return null;
  }
  return (
    <div className={styles.verifyBanner} role="status">
      Confirme seu e-mail para proteger a conta.
      {verifyState === 'sent' ? (
        <span> Link enviado — confira sua caixa de entrada.</span>
      ) : (
        <button type="button" className={styles.verifyBtn} onClick={verifyEmail}>
          Confirmar e-mail
        </button>
      )}
    </div>
  );
}
