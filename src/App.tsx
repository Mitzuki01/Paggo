import { useEffect, useState } from 'react';
import './App.css';
import { WelcomePage } from './pages/Welcome/WelcomePage';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FinanceProvider } from './context/FinanceContext';
import { TransactionsProvider } from './context/TransactionsContext';
import { HomeLayout } from './components/layout/HomeLayout/HomeLayout';
import { AuthPage } from './pages/Auth/AuthPage';
import { OnboardingPage } from './pages/Onboarding/OnboardingPage';
import { LegalPage } from './pages/Legal/LegalPage';
import { useLegalRoute } from './pages/Legal/legalRoute';
import { LoadingScreen } from './components/ui/LoadingScreen';

/** Já passou pela apresentação nesta aba? (depois de sair da conta, volta direto para o login) */
const WELCOME_SEEN_KEY = 'paggo_welcome_seen';
const welcomeSeen = () => {
  // Links do e-mail (redefinir senha, confirmar e-mail) abrem direto no login, que trata o link
  const params = new URLSearchParams(window.location.search);
  if (params.has('reset') || params.has('verify')) return true;
  try {
    return sessionStorage.getItem(WELCOME_SEEN_KEY) === '1';
  } catch {
    return false;
  }
};

function AppContent() {
  const { user, isLoading } = useAuth();
  // Quem não está logado vê primeiro a apresentação do Paggo; de lá vai para o login ou o cadastro
  const [entry, setEntry] = useState<'welcome' | 'login' | 'register'>(() => (welcomeSeen() ? 'login' : 'welcome'));

  const goTo = (next: 'login' | 'register' | 'welcome') => {
    try {
      if (next === 'welcome') sessionStorage.removeItem(WELCOME_SEEN_KEY);
      else sessionStorage.setItem(WELCOME_SEEN_KEY, '1');
    } catch {
      /* sem sessionStorage: só não lembra a escolha */
    }
    setEntry(next);
    window.scrollTo({ top: 0 });
  };

  // Entrou (inclusive pela demonstração da apresentação): ao sair, volta para o login, não para a apresentação
  const loggedIn = Boolean(user);
  const [wasLoggedIn, setWasLoggedIn] = useState(loggedIn);
  if (loggedIn !== wasLoggedIn) {
    // Ajuste de estado no render (padrão do React para "mudou a prop"), sem efeito extra
    setWasLoggedIn(loggedIn);
    if (loggedIn) setEntry('login');
  }
  useEffect(() => {
    if (!loggedIn) return;
    try {
      sessionStorage.setItem(WELCOME_SEEN_KEY, '1');
    } catch {
      /* sem sessionStorage */
    }
  }, [loggedIn]);

  if (isLoading) {
    return <LoadingScreen />;
  }

  if (!user) {
    if (entry === 'welcome') {
      return <WelcomePage onLogin={() => goTo('login')} onSignup={() => goTo('register')} />;
    }
    // key: trocar entre login e cadastro pela apresentação abre a tela certa do zero
    return <AuthPage key={entry} initialMode={entry} onShowWelcome={() => goTo('welcome')} />;
  }

  if (!user.isConfigured) {
    return <OnboardingPage />;
  }

  // Fonte única dos dados do painel: transações (entradas e saídas) + perfil (boletos, limites, metas).
  return (
    <TransactionsProvider>
      <FinanceProvider>
        <HomeLayout />
      </FinanceProvider>
    </TransactionsProvider>
  );
}

export function App() {
  // Termos e Privacidade abrem por cima de qualquer tela (#termos / #privacidade).
  // A tela de origem fica montada e só escondida, então o "Voltar" não perde nada do que foi preenchido.
  const legal = useLegalRoute();

  return (
    <AuthProvider>
      <div style={{ display: legal.route ? 'none' : 'contents' }}>
        <AppContent />
      </div>
      {legal.route && <LegalPage
          key={`${legal.route.doc}-${legal.route.section ?? ''}`}
          route={legal.route} onSwitchDoc={legal.switchDoc} onClose={legal.close} />}
    </AuthProvider>
  );
}
