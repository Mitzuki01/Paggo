/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useEffect, useState } from 'react';
import type { AuthUser, SignupDetails, UserFinancialProfile } from '../types/auth';
import * as authService from '../services/authService';

export type GoogleLoginOutcome =
  | { status: 'logged_in'; user: AuthUser }
  | { status: 'needs_signup'; profile: { name: string; email: string; signupToken: string } };

interface AuthContextType {
  user: AuthUser | null;
  isLoading: boolean;
  login: (email: string, pass: string) => Promise<boolean>;
  loginWithGoogle: (payload: {
    idToken?: string;
    accessToken?: string;
    mockProfile?: { name: string; email: string };
  }) => Promise<GoogleLoginOutcome>;
  register: (name: string, email: string, pass: string, details?: SignupDetails) => Promise<AuthUser>;
  saveFinancialProfile: (profile: UserFinancialProfile) => Promise<void>;
  /** Cadastra/remove o WhatsApp dos lembretes (string vazia remove). O número só vale após o código. */
  saveWhatsAppPhone: (phone: string) => Promise<import('../services/authService').SavePhoneResult>;
  /** Confirma o WhatsApp com o código de 6 dígitos recebido na mensagem. */
  verifyWhatsAppCode: (code: string) => Promise<AuthUser>;
  /** true quando a última gravação do perfil não chegou ao servidor. */
  profileSyncPending: boolean;
  /** Reenvia o perfil que falhou. */
  retryProfileSync: () => void;
  logout: () => void;
  loginAsDemo: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/**
 * Estado de quem está logado. Ler e gravar contas fica em services/authService.ts
 * (integrado à API Node.js + PostgreSQL, com fallback em localStorage).
 */
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(authService.readActiveUser);
  const [isLoading, setIsLoading] = useState<boolean>(() => authService.hasBackendToken());

  const persistUser = (newUser: AuthUser | null) => {
    setUser(newUser);
    authService.writeActiveUser(newUser);
  };

  useEffect(() => {
    if (!authService.hasBackendToken()) return;
    let active = true;
    authService
      .fetchCurrentSessionUser()
      .then((sessionUser) => {
        if (!active) return;
        persistUser(sessionUser);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loginAsDemo = async () => {
    const demoUser = await authService.loginAsDemoRemote();
    persistUser(demoUser);
  };

  const login = async (email: string, pass: string): Promise<boolean> => {
    const loggedUser = await authService.loginRemote(email, pass);
    if (loggedUser) {
      persistUser(loggedUser);
      return true;
    }
    return false;
  };

  const loginWithGoogle = async (payload: {
    idToken?: string;
    accessToken?: string;
    mockProfile?: { name: string; email: string };
  }): Promise<GoogleLoginOutcome> => {
    const outcome = await authService.loginWithGoogleRemote(payload);
    if (outcome.status === 'logged_in') {
      persistUser(outcome.user);
    }
    return outcome;
  };

  const register = async (
    name: string,
    email: string,
    pass: string,
    details?: SignupDetails,
  ): Promise<AuthUser> => {
    const newUser = await authService.registerRemote(name, email, pass, details);
    persistUser(newUser);
    return newUser;
  };

  // Perfil que o servidor não guardou (limites, boletos, cofrinhos): a tela mostra o aviso
  // e "Tentar de novo" reenvia. Qualquer gravação seguinte também reenvia o perfil inteiro.
  const [pendingProfile, setPendingProfile] = useState<UserFinancialProfile | null>(null);

  const saveFinancialProfile = async (profile: UserFinancialProfile) => {
    if (!user) return;
    const optimistic = authService.saveProfile(user, profile);
    persistUser(optimistic);
    const result = await authService.saveProfileRemote(user, profile);
    persistUser(result.user);
    setPendingProfile(result.saved ? null : profile);
  };

  const retryProfileSync = () => {
    if (pendingProfile) void saveFinancialProfile(pendingProfile);
  };

  const saveWhatsAppPhone = async (phone: string) => {
    const result = await authService.savePhoneRemote(phone);
    persistUser(result.user);
    return result;
  };

  const verifyWhatsAppCode = async (code: string) => {
    const updated = await authService.verifyPhoneRemote(code);
    persistUser(updated);
    return updated;
  };

  const logout = () => {
    // Revoga o token no servidor (denylist); a limpeza local acontece mesmo se a API falhar.
    authService.logoutRemote().catch(() => {});
    persistUser(null);
    setPendingProfile(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        login,
        loginWithGoogle,
        register,
        saveFinancialProfile,
        saveWhatsAppPhone,
        verifyWhatsAppCode,
        profileSyncPending: pendingProfile !== null,
        retryProfileSync,
        logout,
        loginAsDemo,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth deve ser usado dentro de um AuthProvider');
  }
  return context;
}
