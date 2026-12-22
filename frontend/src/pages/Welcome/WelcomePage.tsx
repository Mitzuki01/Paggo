import { useState } from 'react';
import {
  LuArrowLeftRight,
  LuArrowRight,
  LuBell,
  LuChartLine,
  LuCheck,
  LuContrast,
  LuEye,
  LuFileUp,
  LuLayoutDashboard,
  LuLightbulb,
  LuListChecks,
  LuLoader,
  LuLock,
  LuMessageCircle,
  LuMoon,
  LuPiggyBank,
  LuPlay,
  LuReceipt,
  LuShieldCheck,
  LuSparkles,
  LuTrash2,
  LuTrendingUp,
  LuType,
  LuUserPlus,
  LuWallet,
} from 'react-icons/lu';
import type { IconType } from 'react-icons';
import { useAuth } from '../../context/AuthContext';
import { usePrefs } from '../../hooks/usePrefs';
import { FONT_STEPS } from '../../constants/palettes';
import { FREE_CATEGORY_LIMITS, FREE_GOALS, FREE_SUBSCRIPTIONS, PREMIUM_PRICE } from '../../data/plans';
import { AccessibilityBar } from '../Auth/AuthWidgets';
import { legalHref } from '../Legal/legalRoute';
import logoLight from '../../assets/images/paggo-logo.png';
import logoDark from '../../assets/images/paggo-logo-escura.png';
import photo from '../../assets/images/login-cofrinho.jpg';
import { useT } from '../../i18n';
import { Rich } from '../../i18n/Rich';
import { LanguageLinks } from '../../components/ui/LanguageLinks';
import { commonMsg as c } from '../../i18n/messages/common';
import {
  welcomeA11y,
  welcomeFeatures,
  welcomeMsg as m,
  welcomeSecurity,
  welcomeSteps,
  type FeatureText,
} from '../../i18n/messages/welcome';
import styles from './Welcome.module.css';

export interface WelcomePageProps {
  /** "Entrar" e "Já tenho conta": abre o login. */
  onLogin: () => void;
  /** "Criar conta grátis": abre o cadastro. */
  onSignup: () => void;
}

interface Feature {
  icon: IconType;
  msg: FeatureText;
  tone?: string;
}

/** O que o Paggo faz, aba por aba (os mesmos nomes do menu do app). Textos em i18n/messages/welcome.ts. */
const FEATURES: Feature[] = [
  { icon: LuLayoutDashboard, msg: welcomeFeatures.dashboard, tone: 'purple' },
  { icon: LuArrowLeftRight, msg: welcomeFeatures.transactions, tone: 'blue' },
  { icon: LuWallet, msg: welcomeFeatures.limits, tone: 'green' },
  { icon: LuReceipt, msg: welcomeFeatures.bills, tone: 'amber' },
  { icon: LuPiggyBank, msg: welcomeFeatures.goals, tone: 'pink' },
  { icon: LuLightbulb, msg: welcomeFeatures.insights, tone: 'teal' },
  { icon: LuSparkles, msg: welcomeFeatures.assistant, tone: 'purple' },
  { icon: LuTrendingUp, msg: welcomeFeatures.market, tone: 'blue' },
];

const STEPS: Feature[] = [
  { icon: LuUserPlus, msg: welcomeSteps.account },
  { icon: LuListChecks, msg: welcomeSteps.month },
  { icon: LuChartLine, msg: welcomeSteps.plan },
];

const ACCESSIBILITY: Feature[] = [
  { icon: LuType, msg: welcomeA11y.bigText },
  { icon: LuContrast, msg: welcomeA11y.contrast },
  { icon: LuEye, msg: welcomeA11y.colorBlind },
  { icon: LuMoon, msg: welcomeA11y.dark },
];

const SECURITY: Feature[] = [
  { icon: LuLock, msg: welcomeSecurity.encrypted },
  { icon: LuShieldCheck, msg: welcomeSecurity.session },
  { icon: LuTrash2, msg: welcomeSecurity.yourData },
];

/**
 * Tela de apresentação, antes do login: o objetivo do Paggo, o que ele faz (as mesmas abas do app),
 * como começar, acessibilidade, segurança e planos. Usa as mesmas preferências do login
 * (letra, contraste, fonte de leitura e modo escuro).
 */
export function WelcomePage({ onLogin, onSignup }: WelcomePageProps) {
  const { loginAsDemo } = useAuth();
  const t = useT();
  const { prefs, updatePrefs } = usePrefs();
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState('');

  const openDemo = async () => {
    setDemoError('');
    setDemoLoading(true);
    try {
      await loginAsDemo();
    } catch {
      setDemoError(t(m.demoUnavailable));
    } finally {
      setDemoLoading(false);
    }
  };

  const pageClass = [
    styles.page,
    prefs.dark ? styles.dark : '',
    prefs.contrast ? styles.highContrast : '',
    prefs.readable ? styles.readable : '',
  ]
    .filter(Boolean)
    .join(' ');

  /** Rolagem suave até a seção (o "pulo" seco do link vira uma descida); respeita quem pediu menos movimento. */
  const scrollToSection = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const id = e.currentTarget.getAttribute('href')?.slice(1);
    const target = id ? document.getElementById(id) : null;
    if (!target) return;
    e.preventDefault();
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Desconta o topo fixo, para o título da seção não ficar escondido atrás dele
    const header = document.querySelector('header')?.getBoundingClientRect().height ?? 0;
    const top = target.getBoundingClientRect().top + window.scrollY - header - 12;
    window.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' });
    history.replaceState(null, '', `#${id}`);
    // Leva o foco junto (teclado e leitor de tela continuam dali) só depois da descida:
    // dar foco no meio da animação faz o navegador cancelar a rolagem suave
    const focusTarget = () => {
      target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    };
    if (reduce) focusTarget();
    else window.setTimeout(focusTarget, 900);
  };

  const demoButton = (className: string = styles.btnGhost) => (
    <button type="button" className={className} onClick={openDemo} disabled={demoLoading} aria-busy={demoLoading}>
      {demoLoading ? <LuLoader className={styles.spin} size={18} aria-hidden="true" /> : <LuPlay size={18} aria-hidden="true" />}
      {t(m.demo)}
    </button>
  );

  return (
    <div className={pageClass} style={{ '--fs': FONT_STEPS[prefs.fontStep] } as React.CSSProperties}>
      <a className={styles.skip} href="#conteudo" onClick={scrollToSection}>
        {t(m.skip)}
      </a>

      {/* ---------- Topo ---------- */}
      <header className={styles.top}>
        <img src={prefs.dark ? logoLight : logoDark} alt="Paggo" className={styles.logo} />
        <nav className={styles.nav} aria-label={t(m.navLabel)}>
          <a href="#funcionalidades" onClick={scrollToSection}>
            {t(m.navFeatures)}
          </a>
          <a href="#como-funciona" onClick={scrollToSection}>
            {t(m.navHow)}
          </a>
          <a href="#seguranca" onClick={scrollToSection}>
            {t(m.navSecurity)}
          </a>
          <a href="#planos" onClick={scrollToSection}>
            {t(m.navPlans)}
          </a>
        </nav>
        <div className={styles.topActions}>
          <AccessibilityBar variant="inline" prefs={prefs} onChange={updatePrefs} />
          <button type="button" className={styles.btnLogin} onClick={onLogin}>
            {t(m.login)}
          </button>
          <button type="button" className={`${styles.btnPrimary} ${styles.btnTop}`} onClick={onSignup}>
            {t(m.signup)}
          </button>
        </div>
      </header>

      <main id="conteudo">
        {/* ---------- Abertura ---------- */}
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroCopy}>
            <span className={styles.eyebrow}>{t(m.eyebrow)}</span>
            <h1 id="hero-title" className={styles.heroTitle}>
              <Rich msg={m.heroTitle} tags={{ accent: (x) => <span>{x}</span> }} />
            </h1>
            <p className={styles.heroText}>
              {t(m.heroText)}
            </p>
            {/* Criar conta e Entrar ficam só no topo; aqui, o convite é conhecer o app por dentro */}
            <div className={styles.heroCta}>
              {demoButton(styles.btnPrimary)}
              <a className={styles.btnGhost} href="#funcionalidades" onClick={scrollToSection}>
                {t(m.seeFeatures)} <LuArrowRight size={19} aria-hidden="true" />
              </a>
            </div>
            {demoError && (
              <p className={styles.demoError} role="alert">
                {demoError}
              </p>
            )}
            <p className={styles.heroNote}>
              {t(m.heroNote)}
            </p>
          </div>

          <div className={styles.heroVisual} aria-hidden="true">
            <div className={styles.photo}>
              <img src={photo} alt="" />
            </div>
            <div className={`${styles.float} ${styles.floatBalance}`}>
              <small>{t(m.floatBalance)}</small>
              <strong>{t(m.floatBalanceValue)}</strong>
              <span className={styles.badgeOk}>{t(m.floatBalanceBadge)}</span>
            </div>
            <div className={`${styles.float} ${styles.floatBill}`}>
              <span className={styles.floatIcon}>
                <LuBell size={18} />
              </span>
              <div>
                <small>{t(m.floatBill)}</small>
                <strong>{t(m.floatBillValue)}</strong>
              </div>
            </div>
            <div className={`${styles.float} ${styles.floatGoal}`}>
              <small>{t(m.floatGoal)}</small>
              <strong>68%</strong>
              <span className={styles.bar}>
                <span style={{ width: '68%' }} />
              </span>
            </div>
          </div>
        </section>

        {/* ---------- Objetivo ---------- */}
        <section className={styles.mission} aria-labelledby="mission-title">
          <h2 id="mission-title">{t(m.missionTitle)}</h2>
          <p>
            {t(m.missionText)}
          </p>
          <ul className={styles.missionPoints}>
            <li>
              <LuCheck aria-hidden="true" /> {t(m.missionPoint1)}
            </li>
            <li>
              <LuCheck aria-hidden="true" /> {t(m.missionPoint2)}
            </li>
            <li>
              <LuCheck aria-hidden="true" /> {t(m.missionPoint3)}
            </li>
          </ul>
        </section>

        {/* ---------- Funcionalidades ---------- */}
        <section id="funcionalidades" className={styles.section} aria-labelledby="features-title">
          <header className={styles.sectionHead}>
            <span className={styles.eyebrow}>{t(m.featuresEyebrow)}</span>
            <h2 id="features-title">{t(m.featuresTitle)}</h2>
            <p>{t(m.featuresText)}</p>
          </header>
          <ul className={styles.features}>
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <li key={f.msg.title.pt} className={styles.feature}>
                  <span className={`${styles.featureIcon} ${styles[`tone_${f.tone ?? 'purple'}`]}`} aria-hidden="true">
                    <Icon size={22} />
                  </span>
                  <h3>{t(f.msg.title)}</h3>
                  <p>{t(f.msg.text)}</p>
                  <ul>
                    {f.msg.points?.map((p) => (
                      <li key={p.pt}>
                        <LuCheck size={15} aria-hidden="true" /> {t(p)}
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        </section>

        {/* ---------- Como funciona ---------- */}
        <section id="como-funciona" className={styles.section} aria-labelledby="how-title">
          <header className={styles.sectionHead}>
            <span className={styles.eyebrow}>{t(m.howEyebrow)}</span>
            <h2 id="how-title">{t(m.howTitle)}</h2>
          </header>
          <ol className={styles.steps}>
            {STEPS.map((s, i) => {
              const Icon = s.icon;
              return (
                <li key={s.msg.title.pt} className={styles.step}>
                  <span className={styles.stepNum} aria-hidden="true">
                    {i + 1}
                  </span>
                  <Icon size={24} className={styles.stepIcon} aria-hidden="true" />
                  <h3>{t(s.msg.title)}</h3>
                  <p>{t(s.msg.text)}</p>
                </li>
              );
            })}
          </ol>
          <p className={styles.importNote}>
            <LuFileUp size={18} aria-hidden="true" /> {t(m.importNote)}
          </p>
        </section>

        {/* ---------- Acessibilidade ---------- */}
        <section className={`${styles.section} ${styles.split}`} aria-labelledby="a11y-title">
          <div>
            <span className={styles.eyebrow}>{t(m.a11yEyebrow)}</span>
            <h2 id="a11y-title">{t(m.a11yTitle)}</h2>
            <p className={styles.splitText}>
              {t(m.a11yText)}
            </p>
            <div className={styles.tryA11y}>
              <AccessibilityBar variant="inline" prefs={prefs} onChange={updatePrefs} />
            </div>
          </div>
          <ul className={styles.miniGrid}>
            {ACCESSIBILITY.map((a) => {
              const Icon = a.icon;
              return (
                <li key={a.msg.title.pt}>
                  <Icon size={22} aria-hidden="true" />
                  <b>{t(a.msg.title)}</b>
                  <small>{t(a.msg.text)}</small>
                </li>
              );
            })}
          </ul>
        </section>

        {/* ---------- Segurança ---------- */}
        <section id="seguranca" className={`${styles.section} ${styles.split}`} aria-labelledby="security-title">
          <div>
            <span className={styles.eyebrow}>{t(m.securityEyebrow)}</span>
            <h2 id="security-title">{t(m.securityTitle)}</h2>
            <p className={styles.splitText}>
              {t(m.securityText)}
            </p>
          </div>
          <ul className={styles.securityList}>
            {SECURITY.map((s) => {
              const Icon = s.icon;
              return (
                <li key={s.msg.title.pt}>
                  <span aria-hidden="true">
                    <Icon size={20} />
                  </span>
                  <div>
                    <b>{t(s.msg.title)}</b>
                    <small>{t(s.msg.text)}</small>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {/* ---------- Planos ---------- */}
        <section id="planos" className={styles.section} aria-labelledby="plans-title">
          <header className={styles.sectionHead}>
            <span className={styles.eyebrow}>{t(m.plansEyebrow)}</span>
            <h2 id="plans-title">{t(m.plansTitle)}</h2>
          </header>
          <div className={styles.plans}>
            <article className={styles.plan}>
              <h3>{t(m.planFree)}</h3>
              <p className={styles.price}>{t(m.planFreePrice)}</p>
              <ul>
                <li>
                  <LuCheck aria-hidden="true" /> {t(m.free1)}
                </li>
                <li>
                  <LuCheck aria-hidden="true" /> {t(m.free2)}
                </li>
                <li>
                  <LuCheck aria-hidden="true" />{' '}
                  {t(m.free3, { goals: FREE_GOALS, limits: FREE_CATEGORY_LIMITS, subs: FREE_SUBSCRIPTIONS })}
                </li>
                <li>
                  <LuCheck aria-hidden="true" /> {t(m.free4)}
                </li>
              </ul>
            </article>
            <article className={`${styles.plan} ${styles.planPremium}`}>
              <h3>
                Premium <span className={styles.soon}>{t(m.soon)}</span>
              </h3>
              <p className={styles.price}>
                {t({ pt: PREMIUM_PRICE, en: PREMIUM_PRICE.replace(',', '.') })} <small>{t(m.perMonth)}</small>
              </p>
              <ul>
                <li>
                  <LuCheck aria-hidden="true" /> {t(m.premium1)}
                </li>
                <li>
                  <LuCheck aria-hidden="true" /> {t(m.premium2)}
                </li>
                <li>
                  <LuCheck aria-hidden="true" /> {t(m.premium3)}
                </li>
                <li>
                  <LuMessageCircle aria-hidden="true" /> {t(m.premium4)}
                </li>
              </ul>
            </article>
          </div>
        </section>

        {/* ---------- Chamada final ---------- */}
        <section className={styles.final} aria-labelledby="final-title">
          <h2 id="final-title">{t(m.finalTitle)}</h2>
          <p>{t(m.finalText)}</p>
          <div className={styles.heroCta}>
            {demoButton(styles.btnWhite)}
            <a className={styles.btnOnDark} href="#conteudo" onClick={scrollToSection}>
              {t(m.backToTop)}
            </a>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <span>{t(m.footer)}</span>
        <span className={styles.footerLinks}>
          <a href={legalHref('termos')}>{t(c.termsOfUse)}</a>
          <a href={legalHref('privacidade')}>{t(c.privacyPolicy)}</a>
        </span>
        <LanguageLinks />
      </footer>
    </div>
  );
}
