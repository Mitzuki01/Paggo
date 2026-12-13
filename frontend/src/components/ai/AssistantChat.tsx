import { useEffect, useRef, useState } from 'react';
import { LuBot, LuPlus, LuSend, LuSparkles, LuTarget, LuX } from 'react-icons/lu';
import { sendChat, type AiUiContext, type ChatAction, type ChatMsg } from '../../services/aiService';
import { brl } from '../../utils/format';
import styles from './Ai.module.css';

interface Msg extends ChatMsg {
  actions?: ChatAction[];
}

interface Props {
  /** Recorte dos dados da tela para as respostas locais (sem API). */
  ui: AiUiContext;
  /** deposit-goal: guarda R$ 50 no cofrinho (mesmo gesto da aba Metas). */
  onDepositGoal?: (goalId: number) => void;
  /** log-expense: leva para a aba Transações anotar o gasto. */
  onOpenTransactions?: () => void;
}

/** Saudação proativa: o assistente abre já resumindo o mês com os números da tela. */
function greeting(ui: AiUiContext): string {
  const balance = (ui.monthIncome ?? 0) - (ui.monthExpense ?? 0);
  if (!ui.monthIncome && !ui.monthExpense) {
    return 'Oi! Sou o assistente do Paggo. Pode perguntar do seu jeito, sem medo de palavra difícil.';
  }
  const mood = balance >= 0 ? `sobraram ${brl(balance)}` : `está faltando ${brl(-balance)}`;
  const watch =
    ui.foodLeft != null && ui.foodLeft <= 100
      ? ` Olho no teto de ${ui.foodLabel ?? 'comida'}: ${ui.foodLeft > 0 ? `só restam ${brl(ui.foodLeft)}` : 'já estourou'}.`
      : '';
  return `Oi! Este mês ${mood} até agora.${watch} Em que posso ajudar?`;
}

/** Sugestões de pergunta que fazem sentido com os dados atuais. */
function quickQuestions(ui: AiUiContext): string[] {
  const list: string[] = [];
  if (ui.foodLeft != null) list.push('Posso pedir pizza hoje?');
  if ((ui.goalLeft ?? 0) > 0) list.push(`Quanto falta para ${ui.goalTitle ? `"${ui.goalTitle}"` : 'a meta'}?`);
  if (ui.subsTotal) list.push('Alguma assinatura minha subiu de preço?');
  list.push('Como está o dólar hoje?');
  return list.slice(0, 4);
}

/**
 * Assistente do Paggo: botão flutuante no canto que abre o chat.
 * Responde curto, em linguagem simples — sem "CDI", "amortização" ou "fluxo de caixa".
 */
export function AssistantChat({ ui, onDepositGoal, onOpenTransactions }: Props) {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  // Rola para a última mensagem quando chega resposta ou abre o painel
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [msgs, thinking, open]);

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || thinking) return;
    setInput('');
    setMsgs((prev) => [...prev, { role: 'user', text: message }]);
    setThinking(true);
    try {
      const history = msgs.slice(-6);
      const res = await sendChat(message, history, ui);
      setMsgs((prev) => [...prev, { role: 'assistant', text: res.reply, actions: res.actions }]);
    } finally {
      setThinking(false);
    }
  };

  const runAction = (action: ChatAction) => {
    if (action.type === 'deposit-goal' && onDepositGoal) {
      onDepositGoal(Number(action.target));
      setMsgs((prev) => [...prev, { role: 'assistant', text: 'Pronto! Guardei R$ 50 no cofrinho — ele encheu um pouquinho mais.' }]);
    } else if (action.type === 'log-expense' && onOpenTransactions) {
      onOpenTransactions();
      setOpen(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className={styles.chatFab}
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? 'Fechar assistente' : 'Abrir assistente do Paggo'}
        aria-expanded={open}
      >
        {open ? <LuX size={22} /> : <LuBot size={24} />}
      </button>

      {open && (
        <section className={styles.chatPanel} role="dialog" aria-label="Assistente do Paggo">
          <header className={styles.chatHead}>
            <span className={styles.chatAvatar} aria-hidden="true"><LuBot size={18} /></span>
            <div>
              <h2>Assistente do Paggo</h2>
              <small>Respostas curtas, sem termos difíceis</small>
            </div>
          </header>

          <div ref={listRef} className={styles.chatList} aria-live="polite">
            {msgs.length === 0 && (
              <div className={styles.chatHello}>
                <p className={styles.bubble}>{greeting(ui)}</p>
                <div className={styles.quickList}>
                  {quickQuestions(ui).map((q) => (
                    <button key={q} type="button" className={styles.quickBtn} onClick={() => send(q)}>
                      <LuSparkles size={13} aria-hidden="true" /> {q}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {msgs.map((m, i) => (
              <div key={i}>
                <p className={`${styles.bubble} ${m.role === 'user' ? styles.bubbleUser : ''}`}>
                  {m.text}
                </p>
                {m.actions?.map((a, j) => (
                  <button key={j} type="button" className={styles.actionBtn} onClick={() => runAction(a)}>
                    {a.type === 'deposit-goal' ? <LuTarget size={13} aria-hidden="true" /> : <LuPlus size={13} aria-hidden="true" />}
                    {a.label}
                  </button>
                ))}
              </div>
            ))}
            {thinking && (
              <p className={styles.bubbleTyping} aria-label="O assistente está escrevendo">
                <span className={styles.dot} />
                <span className={styles.dot} />
                <span className={styles.dot} />
              </p>
            )}
          </div>

          <form
            className={styles.chatForm}
            onSubmit={(e) => {
              e.preventDefault();
              void send(input);
            }}
          >
            <input
              type="text"
              value={input}
              maxLength={300}
              placeholder="Pergunte do seu jeito…"
              onChange={(e) => setInput(e.target.value)}
              aria-label="Sua pergunta"
            />
            <button type="submit" className={styles.chatSend} disabled={!input.trim() || thinking} aria-label="Enviar">
              <LuSend size={17} />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
