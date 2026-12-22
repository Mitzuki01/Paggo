import type { Messages } from '..';

/** Tela de Configurações (#12). */
export const settingsMsg = {
  title: { pt: 'Configurações', en: 'Settings' },
  subtitle: { pt: 'O que muda como o Paggo aparece e funciona para você.', en: 'How Paggo looks and works for you.' },

  // Aparência e leitura
  look: { pt: 'Aparência e leitura', en: 'Look and reading' },
  lookText: { pt: 'Grátis para todos.', en: 'Free for everyone.' },
  theme: { pt: 'Tema', en: 'Theme' },
  themeText: { pt: 'Escuro cansa menos a vista à noite.', en: 'Dark is easier on the eyes at night.' },
  light: { pt: 'Claro', en: 'Light' },
  dark: { pt: 'Escuro', en: 'Dark' },
  fontSize: { pt: 'Tamanho da letra', en: 'Text size' },
  fontSizeText: { pt: 'Vale para todas as telas.', en: 'Applies to every screen.' },
  fontDown: { pt: 'Diminuir letra', en: 'Smaller text' },
  fontUp: { pt: 'Aumentar letra', en: 'Bigger text' },
  fontType: { pt: 'Tipo de letra', en: 'Font' },
  fontDefault: { pt: 'Padrão', en: 'Default' },
  fontDefaultText: { pt: 'Manrope, a letra do Paggo.', en: "Manrope, Paggo's font." },
  fontReadable: { pt: 'Aa Mais fácil de ler', en: 'Aa Easier to read' },
  fontReadableText: {
    pt: 'Letras mais abertas (Lexend). Ajuda quem tem dislexia.',
    en: 'More open letters (Lexend). Helps people with dyslexia.',
  },
  colors: { pt: 'Cores dos gráficos', en: 'Chart colors' },
  colorsText: { pt: 'Para quem tem dificuldade de ver algumas cores.', en: 'For people who have trouble seeing some colors.' },
  language: { pt: 'Idioma', en: 'Language' },
  languageText: {
    pt: 'O inglês ainda está chegando, tela por tela.',
    en: 'English is still arriving, screen by screen.',
  },

  // Meu dinheiro
  money: { pt: 'Meu dinheiro', en: 'My money' },
  moneyText: { pt: 'Usado no saldo, nos limites e no plano da IA.', en: 'Used in your balance, your limits and the AI plan.' },
  salary: { pt: 'Renda principal', en: 'Main income' },
  salaryText: { pt: 'Salário, aposentadoria ou pensão.', en: 'Salary, retirement or pension.' },
  extra: { pt: 'Extras', en: 'Extras' },
  extraText: { pt: 'Bicos e outras entradas.', en: 'Side jobs and other income.' },
  change: { pt: 'Alterar', en: 'Change' },
  changeSalary: { pt: 'Alterar a renda principal', en: 'Change main income' },
  changeExtra: { pt: 'Alterar os extras', en: 'Change extras' },

  // Avisos
  alerts: { pt: 'Avisos', en: 'Reminders' },
  alertsText: { pt: 'Para não esquecer nenhum boleto.', en: 'So you never forget a bill.' },
  whatsapp: { pt: 'Lembretes no WhatsApp', en: 'WhatsApp reminders' },
  whatsappOnText: { pt: 'Ligados no número {phone}.', en: 'On for number {phone}.' },
  whatsappOffText: { pt: 'Um dia antes de cada vencimento.', en: 'One day before each due date.' },
  on: { pt: 'Ligado', en: 'On' },
  off: { pt: 'Desligado', en: 'Off' },
  turnOn: { pt: 'Ligar', en: 'Turn on' },
  swap: { pt: 'Trocar', en: 'Change' },

  // Conta e segurança
  account: { pt: 'Conta e segurança', en: 'Account and security' },
  changePassword: { pt: 'Trocar senha', en: 'Change password' },
  logout: { pt: 'Sair da conta', en: 'Sign out' },
  deleteAccount: { pt: 'Excluir minha conta', en: 'Delete my account' },
  deleteAccountText: { pt: 'Apaga seus dados para sempre.', en: 'Erases your data forever.' },

  // Privacidade
  privacy: { pt: 'Privacidade', en: 'Privacy' },
  privacyText: { pt: 'Seus dados são seus (LGPD).', en: 'Your data belongs to you (LGPD).' },
} satisfies Messages;
