import type React from 'react';

export type Step = 1 | 2;
export type FieldName = 'email' | 'password' | 'confirm' | 'name' | 'cpf' | 'birth' | 'terms';

export const STEP_NAMES: Record<Step, string> = { 1: 'Sua conta', 2: 'Sobre você' };

/**
 * Funções de erro e de estado dos campos do cadastro, criadas no SignupPage (que guarda a validação)
 * e usadas pelos campos de cada passo.
 */
export interface SignupFieldKit {
  /** Marca o campo como visitado: a partir daí o erro aparece. */
  touch: (f: FieldName) => void;
  /** Erro do campo, só depois de visitado. */
  showError: (f: FieldName) => string | null;
  /** Classe da caixa do campo: com erro, certo ou neutra. */
  boxState: (f: FieldName, value: string) => string;
  /** Mensagem de erro (com um complemento opcional, como um link). */
  renderError: (f: FieldName, extra?: React.ReactNode) => React.ReactNode;
  /** id da mensagem ligada ao campo (aria-describedby). */
  describedBy: (f: FieldName) => string;
}
