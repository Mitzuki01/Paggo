import type { Messages } from '..';

/** Textos usados em várias telas: barra de acessibilidade, rodapés, carregando, idioma. */
export const commonMsg = {
  // Barra A− A+ contraste escuro
  a11yToolbar: { pt: 'Acessibilidade', en: 'Accessibility' },
  fontDown: { pt: 'Diminuir tamanho do texto', en: 'Make text smaller' },
  fontDownTitle: { pt: 'Diminuir texto', en: 'Smaller text' },
  fontUp: { pt: 'Aumentar tamanho do texto', en: 'Make text bigger' },
  fontUpTitle: { pt: 'Aumentar texto', en: 'Bigger text' },
  contrast: { pt: 'Alto contraste', en: 'High contrast' },
  darkMode: { pt: 'Modo escuro', en: 'Dark mode' },
  dark: { pt: 'Escuro', en: 'Dark' },
  darkOn: { pt: 'Escuro ativo', en: 'Dark on' },

  // Idioma
  language: { pt: 'Idioma', en: 'Language' },

  // Rodapés e links legais
  secure: { pt: 'Conexão segura', en: 'Secure connection' },
  adultsOnly: { pt: 'Somente maiores de 18 anos', en: 'For adults 18 and over only' },
  terms: { pt: 'Termos', en: 'Terms' },
  privacy: { pt: 'Privacidade', en: 'Privacy' },
  termsOfUse: { pt: 'Termos de Uso', en: 'Terms of Use' },
  privacyPolicy: { pt: 'Política de Privacidade', en: 'Privacy Policy' },

  // Senha
  showPassword: { pt: 'Mostrar senha', en: 'Show password' },
  hidePassword: { pt: 'Ocultar senha', en: 'Hide password' },

  // Carregando
  loading: { pt: 'Carregando Paggo...', en: 'Loading Paggo...' },
  opening: { pt: 'Abrindo...', en: 'Opening...' },
} satisfies Messages;
