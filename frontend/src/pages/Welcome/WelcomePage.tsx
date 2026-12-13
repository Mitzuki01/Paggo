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
import styles from './Welcome.module.css';

export interface WelcomePageProps {
  /** "Entrar" e "Já tenho conta": abre o login. */
  onLogin: () => void;
  /** "Criar conta grátis": abre o cadastro. */
  onSignup: () => void;
}

interface Feature {
  icon: IconType;
  title: string;
  text: string;
  points: string[];
  tone: string;
}

/** O que o Paggo faz, aba por aba (os mesmos nomes do menu do app). */
const FEATURES: Feature[] = [
  {
    icon: LuLayoutDashboard,
    title: 'Painel do mês',
    text: 'Abra o app e veja na hora quanto entrou, quanto saiu e quanto sobrou.',
    points: ['Saldo do mês comparado com o anterior', 'Quanto da renda você está guardando', 'Contas a vencer na mesma tela'],
    tone: 'purple',
  },
  {
    icon: LuArrowLeftRight,
    title: 'Lançamentos',
    text: 'Anote um gasto em poucos toques. O Paggo já sugere a categoria pelo nome.',
    points: ['Registro rápido de entradas e saídas', 'Importa o extrato do banco (OFX ou CSV)', 'Busca e filtros por mês e categoria'],
    tone: 'blue',
  },
  {
    icon: LuWallet,
    title: 'Limites por categoria',
    text: 'Combine quanto quer gastar com comida, lazer, transporte… e acompanhe pela barra.',
    points: ['Aviso quando chega em 80% do limite', 'Quanto ainda dá para gastar por dia', 'Dica para mover sobra de uma categoria para outra'],
    tone: 'green',
  },
  {
    icon: LuReceipt,
    title: 'Boletos e assinaturas',
    text: 'Luz, água, aluguel, streaming: tudo que chega todo mês, num só lugar.',
    points: ['Calendário com os dias de vencimento', 'Lembrete no sino 3 dias antes', 'Avisa quando há plano oficial mais barato'],
    tone: 'amber',
  },
  {
    icon: LuPiggyBank,
    title: 'Metas e cofrinhos',
    text: 'Junte dinheiro para a viagem, a reserva de emergência ou o carro novo.',
    points: ['Quanto guardar por mês para chegar no prazo', 'Depósitos e retiradas com histórico', 'Metas concluídas ficam guardadas'],
    tone: 'pink',
  },
  {
    icon: LuLightbulb,
    title: 'Insights',
    text: 'Um resumo do mês em palavras simples, sem gráfico difícil de entender.',
    points: ['O que merece atenção agora', 'Onde você mais gastou', 'Comparação com o mês passado'],
    tone: 'teal',
  },
  {
    icon: LuSparkles,
    title: 'Assistente com IA',
    text: 'Pergunte do seu jeito, como "dá para guardar R$ 200 este mês?", e receba uma resposta clara.',
    points: ['Plano do mês com 3 ações práticas', 'Conversa em português simples', 'Usa os seus números, não exemplos genéricos'],
    tone: 'purple',
  },
  {
    icon: LuTrendingUp,
    title: 'Mercado hoje',
    text: 'Dólar, euro e notícias de economia no painel, para decidir com informação.',
    points: ['Cotações atualizadas durante o dia', 'Dicas de finanças para o dia a dia', 'Tudo sem sair do app'],
    tone: 'blue',
  },
];

const STEPS: { icon: IconType; title: string; text: string }[] = [
  { icon: LuUserPlus, title: 'Crie sua conta', text: 'Leva cerca de 1 minuto: e-mail, senha e alguns dados básicos.' },
  { icon: LuListChecks, title: 'Conte sobre o seu mês', text: 'Renda, contas fixas, limites e uma meta. Pode pular o que quiser.' },
  { icon: LuChartLine, title: 'Acompanhe e receba o plano', text: 'O painel se monta sozinho e a IA sugere os próximos passos.' },
];

const ACCESSIBILITY: { icon: IconType; title: string; text: string }[] = [
  { icon: LuType, title: 'Letra maior', text: 'Botões A− e A+ em todas as telas.' },
  { icon: LuContrast, title: 'Alto contraste', text: 'Cores fortes para quem enxerga pouco.' },
  { icon: LuEye, title: 'Cores para daltonismo', text: 'Paletas para vermelho/verde e azul/amarelo.' },
  { icon: LuMoon, title: 'Modo escuro', text: 'Mais conforto para os olhos à noite.' },
];

const SECURITY: { icon: IconType; title: string; text: string }[] = [
  { icon: LuLock, title: 'CPF e nascimento criptografados', text: 'Ficam guardados embaralhados no banco, nunca em texto aberto.' },
  { icon: LuShieldCheck, title: 'Sessão protegida', text: 'O acesso à sua conta fica num cookie seguro, fora do alcance de outros sites.' },
  { icon: LuTrash2, title: 'Seus dados, sua decisão', text: 'Você pode excluir a conta e tudo o que guardou, quando quiser (LGPD).' },
];

/**
 * Tela de apresentação, antes do login: o objetivo do Paggo, o que ele faz (as mesmas abas do app),
 * como começar, acessibilidade, segurança e planos. Usa as mesmas preferências do login
 * (letra, contraste, fonte de leitura e modo escuro).
 */
export function WelcomePage({ onLogin, onSignup }: WelcomePageProps) {
  const { loginAsDemo } = useAuth();
  const { prefs, updatePrefs } = usePrefs();
  const [demoLoading, setDemoLoading] = useState(false);
  const [demoError, setDemoError] = useState('');

  const openDemo = async () => {
    setDemoError('');
    setDemoLoading(true);
    try {
      await loginAsDemo();
    } catch {
      setDemoError('A demonstração não está disponível agora. Crie sua conta grátis para conhecer o app.');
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
      Ver demonstração
    </button>
  );

  return (
    <div className={pageClass} style={{ '--fs': FONT_STEPS[prefs.fontStep] } as React.CSSProperties}>
      <a className={styles.skip} href="#conteudo" onClick={scrollToSection}>
        Pular para o conteúdo
      </a>

      {/* ---------- Topo ---------- */}
      <header className={styles.top}>
        <img src={prefs.dark ? logoLight : logoDark} alt="Paggo" className={styles.logo} />
        <nav className={styles.nav} aria-label="Seções da página">
          <a href="#funcionalidades" onClick={scrollToSection}>
            O que faz
          </a>
          <a href="#como-funciona" onClick={scrollToSection}>
            Como funciona
          </a>
          <a href="#seguranca" onClick={scrollToSection}>
            Segurança
          </a>
          <a href="#planos" onClick={scrollToSection}>
            Planos
          </a>
        </nav>
        <div className={styles.topActions}>
          <AccessibilityBar variant="inline" prefs={prefs} onChange={updatePrefs} />
          <button type="button" className={styles.btnLogin} onClick={onLogin}>
            Entrar
          </button>
          <button type="button" className={`${styles.btnPrimary} ${styles.btnTop}`} onClick={onSignup}>
            Criar conta
          </button>
        </div>
      </header>

      <main id="conteudo">
        {/* ---------- Abertura ---------- */}
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroCopy}>
            <span className={styles.eyebrow}>App de finanças pessoais · grátis para começar</span>
            <h1 id="hero-title" className={styles.heroTitle}>
              Seu dinheiro, <span>simples de ver</span> e fácil de planejar.
            </h1>
            <p className={styles.heroText}>
              O Paggo mostra para onde vai cada real, avisa antes das contas vencerem e ajuda você a guardar para os seus
              planos. Tudo em português simples, com letra grande e sem planilha.
            </p>
            {/* Criar conta e Entrar ficam só no topo; aqui, o convite é conhecer o app por dentro */}
            <div className={styles.heroCta}>
              {demoButton(styles.btnPrimary)}
              <a className={styles.btnGhost} href="#funcionalidades" onClick={scrollToSection}>
                Ver o que o Paggo faz <LuArrowRight size={19} aria-hidden="true" />
              </a>
            </div>
            {demoError && (
              <p className={styles.demoError} role="alert">
                {demoError}
              </p>
            )}
            <p className={styles.heroNote}>
              A demonstração abre uma conta de exemplo, sem cadastro.
            </p>
          </div>

          <div className={styles.heroVisual} aria-hidden="true">
            <div className={styles.photo}>
              <img src={photo} alt="" />
            </div>
            <div className={`${styles.float} ${styles.floatBalance}`}>
              <small>Sobrou em novembro</small>
              <strong>R$ 1.240,00</strong>
              <span className={styles.badgeOk}>▲ R$ 180 a mais que outubro</span>
            </div>
            <div className={`${styles.float} ${styles.floatBill}`}>
              <span className={styles.floatIcon}>
                <LuBell size={18} />
              </span>
              <div>
                <small>Conta de luz vence em 3 dias</small>
                <strong>R$ 189,40</strong>
              </div>
            </div>
            <div className={`${styles.float} ${styles.floatGoal}`}>
              <small>Meta: Viagem</small>
              <strong>68%</strong>
              <span className={styles.bar}>
                <span style={{ width: '68%' }} />
              </span>
            </div>
          </div>
        </section>

        {/* ---------- Objetivo ---------- */}
        <section className={styles.mission} aria-labelledby="mission-title">
          <h2 id="mission-title">Para que serve o Paggo</h2>
          <p>
            Muita gente chega no fim do mês sem saber para onde foi o dinheiro. O Paggo nasceu para mudar isso: juntar
            entradas, gastos, contas e metas num só lugar e explicar tudo de um jeito que qualquer pessoa entende, dos
            18 aos 80 anos.
          </p>
          <ul className={styles.missionPoints}>
            <li>
              <LuCheck aria-hidden="true" /> Entender o próprio dinheiro
            </li>
            <li>
              <LuCheck aria-hidden="true" /> Não esquecer nenhuma conta
            </li>
            <li>
              <LuCheck aria-hidden="true" /> Guardar para o que importa
            </li>
          </ul>
        </section>

        {/* ---------- Funcionalidades ---------- */}
        <section id="funcionalidades" className={styles.section} aria-labelledby="features-title">
          <header className={styles.sectionHead}>
            <span className={styles.eyebrow}>O que o Paggo faz</span>
            <h2 id="features-title">Tudo o que você precisa para cuidar do mês</h2>
            <p>As mesmas abas que você vai encontrar no app, uma por uma.</p>
          </header>
          <ul className={styles.features}>
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <li key={f.title} className={styles.feature}>
                  <span className={`${styles.featureIcon} ${styles[`tone_${f.tone}`]}`} aria-hidden="true">
                    <Icon size={22} />
                  </span>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                  <ul>
                    {f.points.map((p) => (
                      <li key={p}>
                        <LuCheck size={15} aria-hidden="true" /> {p}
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
            <span className={styles.eyebrow}>Como funciona</span>
            <h2 id="how-title">Em 3 passos você já está usando</h2>
          </header>
          <ol className={styles.steps}>
            {STEPS.map((s, i) => {
              const Icon = s.icon;
              return (
                <li key={s.title} className={styles.step}>
                  <span className={styles.stepNum} aria-hidden="true">
                    {i + 1}
                  </span>
                  <Icon size={24} className={styles.stepIcon} aria-hidden="true" />
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </li>
              );
            })}
          </ol>
          <p className={styles.importNote}>
            <LuFileUp size={18} aria-hidden="true" /> Já anota seus gastos no banco? Importe o extrato e o Paggo organiza para você.
          </p>
        </section>

        {/* ---------- Acessibilidade ---------- */}
        <section className={`${styles.section} ${styles.split}`} aria-labelledby="a11y-title">
          <div>
            <span className={styles.eyebrow}>Para todo mundo</span>
            <h2 id="a11y-title">Feito para ler com calma</h2>
            <p className={styles.splitText}>
              Palavras simples, botões grandes e nada de termo técnico. Experimente agora: estes botões já mudam esta
              página.
            </p>
            <div className={styles.tryA11y}>
              <AccessibilityBar variant="inline" prefs={prefs} onChange={updatePrefs} />
            </div>
          </div>
          <ul className={styles.miniGrid}>
            {ACCESSIBILITY.map((a) => {
              const Icon = a.icon;
              return (
                <li key={a.title}>
                  <Icon size={22} aria-hidden="true" />
                  <b>{a.title}</b>
                  <small>{a.text}</small>
                </li>
              );
            })}
          </ul>
        </section>

        {/* ---------- Segurança ---------- */}
        <section id="seguranca" className={`${styles.section} ${styles.split}`} aria-labelledby="security-title">
          <div>
            <span className={styles.eyebrow}>Segurança e LGPD</span>
            <h2 id="security-title">Seus dados ficam protegidos</h2>
            <p className={styles.splitText}>
              O Paggo não pede senha de banco e não movimenta o seu dinheiro. Ele só organiza o que você anota ou importa.
            </p>
          </div>
          <ul className={styles.securityList}>
            {SECURITY.map((s) => {
              const Icon = s.icon;
              return (
                <li key={s.title}>
                  <span aria-hidden="true">
                    <Icon size={20} />
                  </span>
                  <div>
                    <b>{s.title}</b>
                    <small>{s.text}</small>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {/* ---------- Planos ---------- */}
        <section id="planos" className={styles.section} aria-labelledby="plans-title">
          <header className={styles.sectionHead}>
            <span className={styles.eyebrow}>Planos</span>
            <h2 id="plans-title">Comece grátis, sem cartão</h2>
          </header>
          <div className={styles.plans}>
            <article className={styles.plan}>
              <h3>Grátis</h3>
              <p className={styles.price}>R$ 0</p>
              <ul>
                <li>
                  <LuCheck aria-hidden="true" /> Painel, lançamentos e insights
                </li>
                <li>
                  <LuCheck aria-hidden="true" /> Boletos, assinaturas e lembretes
                </li>
                <li>
                  <LuCheck aria-hidden="true" /> Até {FREE_GOALS} metas, {FREE_CATEGORY_LIMITS} limites e {FREE_SUBSCRIPTIONS} assinaturas
                </li>
                <li>
                  <LuCheck aria-hidden="true" /> Plano da IA uma vez por mês
                </li>
              </ul>
            </article>
            <article className={`${styles.plan} ${styles.planPremium}`}>
              <h3>
                Premium <span className={styles.soon}>em breve</span>
              </h3>
              <p className={styles.price}>
                {PREMIUM_PRICE} <small>por mês</small>
              </p>
              <ul>
                <li>
                  <LuCheck aria-hidden="true" /> Tudo o que o plano grátis tem
                </li>
                <li>
                  <LuCheck aria-hidden="true" /> Gráfico do ano inteiro
                </li>
                <li>
                  <LuCheck aria-hidden="true" /> Metas, limites e assinaturas sem teto
                </li>
                <li>
                  <LuMessageCircle aria-hidden="true" /> Mais planos e conversas com a IA
                </li>
              </ul>
            </article>
          </div>
        </section>

        {/* ---------- Chamada final ---------- */}
        <section className={styles.final} aria-labelledby="final-title">
          <h2 id="final-title">Pronto para ver o seu dinheiro com outros olhos?</h2>
          <p>Veja o Paggo funcionando com uma conta de exemplo. Para criar a sua, use o botão lá em cima. É grátis.</p>
          <div className={styles.heroCta}>
            {demoButton(styles.btnWhite)}
            <a className={styles.btnOnDark} href="#conteudo" onClick={scrollToSection}>
              Voltar ao início
            </a>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <span>Paggo · Somente maiores de 18 anos</span>
        <span className={styles.footerLinks}>
          <a href={legalHref('termos')}>Termos de Uso</a>
          <a href={legalHref('privacidade')}>Política de Privacidade</a>
        </span>
      </footer>
    </div>
  );
}
