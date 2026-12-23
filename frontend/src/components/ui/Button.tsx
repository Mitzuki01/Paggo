import type { ComponentPropsWithRef } from 'react';
import s from './Button.module.css';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'sm';

export interface ButtonProps extends ComponentPropsWithRef<'button'> {
  /**
   * primary: ação principal (roxo). secondary e ghost: contorno (o ghost não "afunda" ao clicar,
   * para ações como "Cancelar"). danger: apagar.
   */
  variant?: ButtonVariant;
  /** md: padrão das telas e janelas. sm: compacto (topo e cartões do Início). */
  size?: ButtonSize;
}

/**
 * Botão do Paggo: um só componente para as ações das telas internas e janelas (#20).
 * Antes cada tela tinha a sua cópia (btnPrimary, btnSecondary…) e componentes de `components/`
 * importavam o CSS de `pages/Transactions`. Ajustes de contexto continuam por `className`.
 *
 * @example <Button variant="ghost" onClick={onClose}>Cancelar</Button>
 */
export function Button({ variant = 'primary', size = 'md', type = 'button', className, ...rest }: ButtonProps) {
  const cls = [s.btn, s[variant], size === 'sm' ? s.sm : '', className].filter(Boolean).join(' ');
  return <button type={type} className={cls} {...rest} />;
}
