import { useT, type Msg } from '../../i18n';
import { commonMsg } from '../../i18n/messages/common';

export interface LoadingScreenProps {
  /** Texto mostrado no centro da tela. */
  message?: Msg;
}

/** Tela cheia de "carregando", usada enquanto o app descobre quem está logado. */
export function LoadingScreen({ message = commonMsg.loading }: LoadingScreenProps) {
  const t = useT();
  return (
    <div
      role="status"
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        // Cores da paleta do app (antes era azul sobre preto, fora da paleta roxa)
        background: 'var(--paggo-fundo-claro)',
        color: 'var(--violet-700)',
        fontSize: '1.1rem',
        fontWeight: 600,
      }}
    >
      {t(message)}
    </div>
  );
}
