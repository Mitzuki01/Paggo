import { Fragment, type ReactNode } from 'react';
import { useT, type Msg, type MsgVars } from '.';

/**
 * Texto traduzido com partes destacadas. Cada língua marca o trecho do seu jeito:
 *
 * @example
 * <Rich
 *   msg={{ pt: 'Seu dinheiro, <a>simples de ver</a>.', en: 'Your money, <a>easy to see</a>.' }}
 *   tags={{ a: (s) => <span className={styles.accent}>{s}</span> }}
 * />
 */
export function Rich({ msg, vars, tags }: { msg: Msg; vars?: MsgVars; tags: Record<string, (chunk: string) => ReactNode> }) {
  const t = useT();
  // split com 2 grupos devolve: [texto, tag, trecho, texto, tag, trecho, texto…]
  const parts = t(msg, vars).split(/<(\w+)>(.*?)<\/\1>/g);
  return (
    <>
      {parts.map((part, i) => {
        if (i % 3 === 0) return part ? <Fragment key={i}>{part}</Fragment> : null;
        if (i % 3 === 2) return null;
        const render = tags[part];
        const chunk = parts[i + 1];
        return <Fragment key={i}>{render ? render(chunk) : chunk}</Fragment>;
      })}
    </>
  );
}
