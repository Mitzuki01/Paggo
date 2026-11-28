/**
 * Login com Google (Google Identity Services - ID token verificado no servidor)
 * com fallback opcional de mock funcional para apresentação do Hackathon.
 */

export interface GoogleProfile {
  name: string;
  email: string;
  picture?: string;
  /** Ticket emitido por /auth/google quando o e-mail ainda não tem conta. */
  signupToken?: string;
}

export interface GoogleSignInResult {
  /** ID token (JWT) do Google — verificado no servidor contra GOOGLE_CLIENT_ID. */
  idToken?: string;
  isMock: boolean;
  profile?: GoogleProfile;
}

interface IdCredentialResponse {
  credential?: string;
  error?: string;
}

interface GoogleId {
  initialize: (config: { client_id: string; callback: (response: IdCredentialResponse) => void }) => void;
  prompt: (listener?: (notification: {
    isNotDisplayed: () => boolean;
    isSkippedMoment: () => boolean;
    isDismissedMoment: () => boolean;
  }) => void) => void;
}

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleId } };
  }
}

const GSI_SRC = 'https://accounts.google.com/gsi/client';

export const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || '';

export const isGoogleConfigured = () => GOOGLE_CLIENT_ID.length > 0;

export const isGoogleMockEnabled = () =>
  (import.meta.env.VITE_ENABLE_GOOGLE_MOCK as string | undefined)?.trim() === 'true';

let scriptPromise: Promise<void> | null = null;

function loadGoogleScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = GSI_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('Não foi possível carregar o serviço do Google. Verifique sua conexão.'));
    };
    document.head.appendChild(script);
  });

  return scriptPromise;
}

/**
 * Abre o pop-up do Google (quando VITE_GOOGLE_CLIENT_ID estiver configurado)
 * ou retorna uma conta Google simulada para o fluxo do Hackathon.
 */
export async function signInWithGoogle(): Promise<GoogleSignInResult> {
  if (!isGoogleConfigured()) {
    if (isGoogleMockEnabled()) {
      return {
        isMock: true,
        profile: {
          name: 'Júlia Mendes',
          email: 'julia.paggo@gmail.com',
        },
      };
    }
    throw new Error('Login com Google ainda não configurado (falta VITE_GOOGLE_CLIENT_ID).');
  }

  await loadGoogleScript();
  if (!window.google?.accounts?.id) throw new Error('Serviço do Google indisponível no momento.');

  const idToken = await new Promise<string>((resolve, reject) => {
    const googleId = window.google?.accounts?.id;
    if (!googleId) {
      reject(new Error('Serviço do Google indisponível no momento.'));
      return;
    }
    googleId.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: (response) => {
        if (!response.credential) {
          reject(new Error('O Google não autorizou o acesso.'));
          return;
        }
        resolve(response.credential);
      },
    });
    googleId.prompt((notification) => {
      if (notification.isNotDisplayed() || notification.isDismissedMoment()) {
        reject(new Error('A janela do Google foi fechada antes de concluir o login.'));
      }
    });
  });

  return { isMock: false, idToken };
}
