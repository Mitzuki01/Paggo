import type { Messages } from '..';

/** Login, "esqueci a senha" e links por e-mail (tela Entrar). */
export const loginMsg = {
  // Painel roxo
  heroLine1: { pt: 'Seu dinheiro,', en: 'Your money,' },
  heroLine2: { pt: 'do seu jeito.', en: 'your way.' },
  heroText: {
    pt: 'Veja para onde vai cada real, crie metas para os seus sonhos e receba um plano de ação com IA, tudo em linguagem simples.',
    en: 'See where every real goes, set goals for your dreams and get an AI action plan, all in plain language.',
  },
  cardBalance: { pt: 'Saldo do mês', en: 'Balance this month' },
  cardBalanceValue: { pt: 'R$ 4.280,90', en: 'R$ 4,280.90' },
  cardGoal: { pt: 'Meta: Viagem', en: 'Goal: Trip' },
  cardPiggy: { pt: 'Cofrinho', en: 'Piggy bank' },
  cardPiggyValue: { pt: '+ R$ 150,00 hoje', en: '+ R$ 150.00 today' },
  badgeData: { pt: '<b>Dados protegidos</b> pela LGPD', en: '<b>Data protected</b> by Brazilian law (LGPD)' },
  badgeFree: { pt: '<b>Grátis</b> para começar', en: '<b>Free</b> to start' },

  // Formulário
  title: { pt: 'Bem-vindo de volta', en: 'Welcome back' },
  subtitle: {
    pt: 'Entre para ver seus gastos, metas e o plano que a IA preparou para você.',
    en: 'Sign in to see your spending, your goals and the plan the AI made for you.',
  },
  google: { pt: 'Entrar com Google', en: 'Sign in with Google' },
  orEmail: { pt: 'ou entre com seu e-mail', en: 'or sign in with your email' },
  email: { pt: 'E-mail', en: 'Email' },
  emailPlaceholder: { pt: 'seu.nome@email.com', en: 'your.name@email.com' },
  password: { pt: 'Senha', en: 'Password' },
  passwordPlaceholder: { pt: 'Sua senha', en: 'Your password' },
  remember: { pt: 'Lembrar de mim', en: 'Remember me' },
  forgot: { pt: 'Esqueci minha senha', en: 'I forgot my password' },
  submit: { pt: 'Entrar', en: 'Sign in' },
  demo: { pt: 'Entrar no Modo Demonstração (1 clique)', en: 'Try the demo (1 click)' },
  noAccount: { pt: 'Ainda não tem conta?', en: "Don't have an account yet?" },
  createFree: { pt: 'Criar conta grátis', en: 'Create a free account' },
  showWelcome: { pt: 'Conhecer o Paggo: o que o app faz', en: 'Get to know Paggo: what the app does' },

  // Mensagens
  fillBoth: { pt: 'Informe seu e-mail e sua senha.', en: 'Enter your email and your password.' },
  invalidEmail: {
    pt: 'Digite um e-mail válido, por exemplo: nome@email.com.',
    en: 'Enter a valid email, for example: name@email.com.',
  },
  wrongLogin: {
    pt: 'E-mail ou senha incorretos. Confira os dados e tente de novo.',
    en: 'Wrong email or password. Check them and try again.',
  },
  loginFailed: { pt: 'Não foi possível fazer login agora.', en: "We couldn't sign you in right now." },
  demoFailed: { pt: 'Não foi possível abrir o Modo Demonstração.', en: "We couldn't open the demo." },
  forgotNeedsEmail: {
    pt: 'Digite o e-mail da sua conta no campo acima para redefinir a senha.',
    en: 'Type your account email in the field above to reset your password.',
  },
  forgotSent: {
    pt: 'Se este e-mail existir, enviaremos um link de redefinição.',
    en: "If this email has an account, we'll send you a reset link.",
  },
  newPasswordPrompt: {
    pt: 'Digite sua nova senha (mínimo 8 caracteres):',
    en: 'Type your new password (at least 8 characters):',
  },
  passwordTooShort: { pt: 'A senha precisa ter pelo menos 8 caracteres.', en: 'The password needs at least 8 characters.' },
  passwordReset: { pt: 'Senha redefinida! Faça login com a nova senha.', en: 'Password reset! Sign in with your new password.' },
  resetFailed: { pt: 'Não foi possível redefinir a senha agora.', en: "We couldn't reset your password right now." },
  resetLinkInvalid: { pt: 'Link de redefinição inválido ou expirado.', en: 'This reset link is invalid or has expired.' },
  emailConfirmed: { pt: 'E-mail confirmado! Obrigado.', en: 'Email confirmed! Thank you.' },
  verifyLinkInvalid: { pt: 'Link de confirmação inválido ou expirado.', en: 'This confirmation link is invalid or has expired.' },
  verifyAfterLogin: {
    pt: 'Faça login para concluir a confirmação do seu e-mail.',
    en: 'Sign in to finish confirming your email.',
  },
} satisfies Messages;

/** Cadastro em 2 passos ("Sua conta" → "Sobre você"). */
export const signupMsg = {
  // Painel roxo
  heroLine1: { pt: 'Sua conta em', en: 'Your account in' },
  heroLine2: { pt: '2 passos simples.', en: '2 simple steps.' },
  heroText: {
    pt: 'Leva só 1 minuto. Depois, o Paggo monta com você um plano para o seu dinheiro.',
    en: 'It takes just 1 minute. Then Paggo helps you build a plan for your money.',
  },
  stepsLabel: { pt: 'Etapas do cadastro', en: 'Sign-up steps' },
  step1: { pt: 'Sua conta', en: 'Your account' },
  step2: { pt: 'Sobre você', en: 'About you' },
  stepDone: { pt: ' (concluído)', en: ' (done)' },
  stepCurrent: { pt: ' (passo atual)', en: ' (current step)' },
  cardCreated: { pt: 'Conta criada', en: 'Account created' },
  cardAllSet: { pt: 'Tudo certo!', en: 'All set!' },
  cardPlan: { pt: 'Seu plano', en: 'Your plan' },
  cardPlanReady: { pt: 'Pronto em 1 min', en: 'Ready in 1 min' },
  badgeAdults: { pt: '<b>Só maiores</b> de 18 anos', en: '<b>Adults only</b>, 18 and over' },

  // Cabeçalho do formulário
  progress: { pt: 'Passo <b>{step} de 2</b> · {name}', en: 'Step <b>{step} of 2</b> · {name}' },
  title1: { pt: 'Crie sua conta grátis', en: 'Create your free account' },
  title2: { pt: 'Agora, conte um pouco sobre você', en: 'Now, tell us a little about yourself' },
  subtitle1: {
    pt: 'Use o Google ou seu e-mail. É com eles que você vai entrar no Paggo.',
    en: "Use Google or your email. That's how you'll sign in to Paggo.",
  },
  subtitle2: { pt: 'Esses dados deixam sua conta segura. Só você vê.', en: 'This keeps your account safe. Only you can see it.' },

  // Passo 1
  google: { pt: 'Cadastrar com Google', en: 'Sign up with Google' },
  orEmail: { pt: 'ou crie com seu e-mail', en: 'or sign up with your email' },
  emailHint: {
    pt: 'Você vai usar esse e-mail para entrar e receber avisos importantes.',
    en: "You'll use this email to sign in and get important notices.",
  },
  emailTakenLogin: { pt: 'Entrar com ele', en: 'Sign in with it' },
  passwordLabel: { pt: 'Crie uma senha', en: 'Create a password' },
  passwordPlaceholder: { pt: 'Mínimo de 8 caracteres', en: 'At least 8 characters' },
  strength: { pt: 'Força da senha', en: 'Password strength' },
  rulesLabel: { pt: 'O que a senha precisa ter', en: 'What the password needs' },
  ruleDone: { pt: ' (feito)', en: ' (done)' },
  ruleMissing: { pt: ' (falta)', en: ' (missing)' },
  confirmLabel: { pt: 'Repita a senha', en: 'Repeat the password' },
  confirmPlaceholder: { pt: 'Digite a mesma senha', en: 'Type the same password' },
  showConfirm: { pt: 'Mostrar senha repetida', en: 'Show repeated password' },
  hideConfirm: { pt: 'Ocultar senha repetida', en: 'Hide repeated password' },
  confirmOk: { pt: 'As senhas são iguais.', en: 'The passwords match.' },
  confirmHint: { pt: 'Repetir a senha evita erro de digitação.', en: 'Repeating the password helps avoid typos.' },
  continue: { pt: 'Continuar', en: 'Continue' },
  haveAccount: { pt: 'Já tem conta?', en: 'Already have an account?' },
  login: { pt: 'Entrar', en: 'Sign in' },

  // Passo 2
  googleAccount: { pt: 'Conta Google: <b>{email}</b>', en: 'Google account: <b>{email}</b>' },
  nameLabel: { pt: 'Nome completo', en: 'Full name' },
  namePlaceholder: { pt: 'Como está no seu documento', en: 'As it appears on your ID' },
  nameHint: {
    pt: 'Nome e sobrenome, como no documento. Vamos te chamar pelo primeiro nome.',
    en: "First and last name, as on your ID. We'll call you by your first name.",
  },
  cpfLabel: { pt: 'CPF', en: 'CPF (Brazilian tax ID)' },
  cpfTakenLogin: { pt: 'Quer entrar?', en: 'Want to sign in?' },
  cpfHint: {
    pt: 'Confirma que a conta é sua. Fica guardado em segurança. Só você vê.',
    en: 'It confirms the account is yours. It is stored safely. Only you can see it.',
  },
  birthLabel: { pt: 'Data de nascimento', en: 'Date of birth' },
  birthPlaceholder: { pt: 'dd/mm/aaaa', en: 'dd/mm/yyyy' },
  birthHint: { pt: 'O Paggo é só para maiores de 18 anos.', en: 'Paggo is only for adults 18 and over.' },
  terms: {
    pt: 'Li e aceito os <terms>Termos de Uso</terms> e a <privacy>Política de Privacidade</privacy> do Paggo.',
    en: "I have read and accept Paggo's <terms>Terms of Use</terms> and <privacy>Privacy Policy</privacy>.",
  },
  back: { pt: 'Voltar', en: 'Back' },
  create: { pt: 'Criar minha conta', en: 'Create my account' },

  // Mensagens
  createFailed: { pt: 'Não foi possível criar sua conta agora.', en: "We couldn't create your account right now." },
} satisfies Messages;

/** Erros e dicas da validação do cadastro (signupValidation.ts e SignupPage). */
export const validationMsg = {
  emailEmpty: { pt: 'Digite seu e-mail.', en: 'Enter your email.' },
  emailInvalid: {
    pt: 'Digite um e-mail válido, por exemplo: nome@email.com.',
    en: 'Enter a valid email, for example: name@email.com.',
  },
  passwordEmpty: { pt: 'Crie uma senha.', en: 'Create a password.' },
  passwordWeak: {
    pt: 'A senha precisa ter 8 caracteres ou mais, com letra e número.',
    en: 'The password needs 8 or more characters, with a letter and a number.',
  },
  confirmEmpty: { pt: 'Repita a senha.', en: 'Repeat the password.' },
  confirmDiff: { pt: 'As senhas não são iguais.', en: "The passwords don't match." },
  termsMissing: {
    pt: 'Para criar a conta, você precisa aceitar os termos.',
    en: 'To create the account, you need to accept the terms.',
  },

  ruleLength: { pt: '8 caracteres ou mais', en: '8 or more characters' },
  ruleLetter: { pt: 'Uma letra', en: 'A letter' },
  ruleNumber: { pt: 'Um número', en: 'A number' },
  strengthWeak: { pt: 'Fraca: siga as dicas abaixo', en: 'Weak: follow the tips below' },
  strengthMedium: { pt: 'Média: coloque um símbolo para ficar forte', en: 'Medium: add a symbol to make it strong' },
  strengthStrong: { pt: 'Forte: ótima senha!', en: 'Strong: great password!' },

  nameEmpty: { pt: 'Digite seu nome completo.', en: 'Enter your full name.' },
  nameLetters: { pt: 'Use só letras no nome.', en: 'Use only letters in your name.' },
  nameShort: {
    pt: 'Digite nome e sobrenome, como no seu documento.',
    en: 'Enter your first and last name, as on your ID.',
  },

  cpfEmpty: { pt: 'Digite seu CPF.', en: 'Enter your CPF.' },
  cpfShort: { pt: 'O CPF tem 11 números. Confere se faltou algum?', en: 'A CPF has 11 digits. Is one missing?' },
  cpfInvalid: { pt: 'Esse CPF não parece certo. Confere os números?', en: "This CPF doesn't look right. Can you check the digits?" },

  birthEmpty: { pt: 'Digite sua data de nascimento.', en: 'Enter your date of birth.' },
  birthFormat: {
    pt: 'Use o formato dia/mês/ano, por exemplo 14/03/1990.',
    en: 'Use day/month/year, for example 14/03/1990.',
  },
  birthNotReal: { pt: 'Essa data não existe. Confere o dia e o mês?', en: "This date doesn't exist. Can you check the day and month?" },
  birthFuture: { pt: 'A data de nascimento não pode ser no futuro.', en: "The date of birth can't be in the future." },
  birthMinor: { pt: 'O app é para maiores de 18 anos.', en: 'The app is for adults 18 and over.' },
  birthTooOld: { pt: 'Confere o ano de nascimento?', en: 'Can you check the year of birth?' },
} satisfies Messages;
