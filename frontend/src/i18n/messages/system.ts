import type { Messages } from '..';

/** Mensagens dos serviços (conexão com a API), mostradas em qualquer tela. */
export const systemMsg = {
  offline: { pt: 'Sem conexão. Tente de novo em instantes.', en: 'No connection. Please try again in a moment.' },
  serverDown: { pt: 'Servidor indisponível no momento.', en: 'The server is unavailable right now.' },
  requestError: { pt: 'Erro na requisição ({status}).', en: 'Request error ({status}).' },
  unexpected: { pt: 'Resposta inesperada do servidor.', en: 'Unexpected response from the server.' },
} satisfies Messages;
