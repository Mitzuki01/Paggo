import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { LuBell, LuChevronRight, LuEye, LuLock, LuMoon, LuShield, LuSun, LuWallet } from 'react-icons/lu';
import { useAuth } from '../../context/AuthContext';
import { usePrefs } from '../../hooks/usePrefs';
import { isDemoSession } from '../../services/apiClient';
import { CHART_PALETTES, FONT_STEPS, FONT_STEP_NAMES, PALETTE_OPTIONS } from '../../constants/palettes';
import { brl } from '../../utils/format';
import { legalHref } from '../Legal/legalRoute';
import { Button } from '../../components/ui/Button';
import { fade } from '../../components/animations/fade';
import { ProfileDialogs, type ProfileDialog } from '../../components/layout/TopNav/ProfileDialogs';
import st from './Settings.module.css';

/** Título de cada cartão: ícone, nome e uma linha explicando para que serve. */
function CardHead({ icon, title, text, id }: { icon: ReactNode; title: string; text: string; id: string }) {
  return (
    <header className={st.cardHead}>
      <span className={st.cardIcon} aria-hidden="true">
        {icon}
      </span>
      <div>
        <h2 id={id}>{title}</h2>
        <span>{text}</span>
      </div>
    </header>
  );
}

/** Uma linha do cartão: nome e explicação à esquerda, controle à direita (desce no celular). */
function Row({ label, text, labelId, children }: { label: string; text?: string; labelId?: string; children: ReactNode }) {
  return (
    <div className={st.row}>
      <div className={st.rowText}>
        <strong id={labelId}>{label}</strong>
        {text && <span>{text}</span>}
      </div>
      <div className={st.rowControl}>{children}</div>
    </div>
  );
}

/** Linha que abre algo (janela ou página): o texto todo é o botão. */
function LinkRow({ label, text, danger, onClick, href }: { label: string; text?: string; danger?: boolean; onClick?: () => void; href?: string }) {
  const content = (
    <>
      <span className={st.rowText}>
        <strong className={danger ? st.danger : ''}>{label}</strong>
        {text && <span>{text}</span>}
      </span>
      <LuChevronRight size={18} aria-hidden="true" className={st.chevron} />
    </>
  );
  return href ? (
    <a className={st.linkRow} href={href}>
      {content}
    </a>
  ) : (
    <button type="button" className={st.linkRow} onClick={onClick}>
      {content}
    </button>
  );
}

/**
 * Setas do teclado movem entre as opções de um grupo e já escolhem (padrão de "radio" que
 * leitores de tela anunciam). Só a opção marcada entra no Tab, para o Tab pular o grupo.
 */
function onRadioKeys(e: KeyboardEvent<HTMLDivElement>) {
  const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
  if (!step) return;
  const radios = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
  const i = radios.indexOf(document.activeElement as HTMLButtonElement);
  if (i < 0) return;
  e.preventDefault();
  const next = radios[(i + step + radios.length) % radios.length];
  next.focus();
  next.click();
}

/**
 * Configurações (#12): junta o que antes ficava espalhado no topo (menu de acessibilidade, tema e
 * menu do perfil). Abre pela engrenagem do topo e pelo item "Configurações" do perfil.
 * Acessibilidade é grátis para todos. Renda, senha, WhatsApp e excluir conta usam as mesmas janelas
 * do menu do perfil.
 */
export function SettingsPage({ dark, onToggleTheme }: { dark: boolean; onToggleTheme: () => void }) {
  const { user, logout } = useAuth();
  const { prefs, updatePrefs } = usePrefs();
  const [dialog, setDialog] = useState<ProfileDialog>(null);
  // A conta demo é compartilhada com a banca: não troca senha, WhatsApp nem é excluída
  const demo = isDemoSession();
  const maxStep = FONT_STEPS.length - 1;
  const profile = user?.profile;

  return (
    <main className={st.page}>
      <motion.section {...fade(0)} className={st.head}>
        <h1 className={st.title}>Configurações</h1>
        <p className={st.subtitle}>O que muda como o Paggo aparece e funciona para você.</p>
      </motion.section>

      <div className={st.grid}>
        {/* Aparência e leitura */}
        <motion.section {...fade(1)} className={st.card} aria-labelledby="cfg-aparencia">
          <CardHead id="cfg-aparencia" icon={<LuEye size={18} />} title="Aparência e leitura" text="Grátis para todos." />

          <Row label="Tema" text="Escuro cansa menos a vista à noite." labelId="cfg-tema">
            <div className={st.seg} role="radiogroup" aria-labelledby="cfg-tema" onKeyDown={onRadioKeys}>
              {[false, true].map((isDark) => (
                <button
                  key={String(isDark)}
                  type="button"
                  role="radio"
                  aria-checked={dark === isDark}
                  tabIndex={dark === isDark ? 0 : -1}
                  className={dark === isDark ? st.segOn : ''}
                  onClick={() => dark !== isDark && onToggleTheme()}
                >
                  {isDark ? <LuMoon size={16} aria-hidden="true" /> : <LuSun size={16} aria-hidden="true" />}
                  {isDark ? 'Escuro' : 'Claro'}
                </button>
              ))}
            </div>
          </Row>

          <Row label="Tamanho da letra" text="Vale para todas as telas." labelId="cfg-letra">
            <div className={st.stepper} role="group" aria-labelledby="cfg-letra">
              <Button
                variant="secondary"
                className={st.stepBtn}
                disabled={prefs.fontStep <= 0}
                onClick={() => updatePrefs({ fontStep: Math.max(0, prefs.fontStep - 1) })}
                aria-label="Diminuir letra"
              >
                A−
              </Button>
              <b aria-live="polite">{FONT_STEP_NAMES[prefs.fontStep] ?? 'Normal'}</b>
              <Button
                variant="secondary"
                className={st.stepBtn}
                disabled={prefs.fontStep >= maxStep}
                onClick={() => updatePrefs({ fontStep: Math.min(maxStep, prefs.fontStep + 1) })}
                aria-label="Aumentar letra"
              >
                A+
              </Button>
            </div>
          </Row>

          <div className={st.block}>
            <strong id="cfg-tipo">Tipo de letra</strong>
            <div className={st.choices} role="radiogroup" aria-labelledby="cfg-tipo" onKeyDown={onRadioKeys}>
              {[false, true].map((readable) => (
                <button
                  key={String(readable)}
                  type="button"
                  role="radio"
                  aria-checked={prefs.readable === readable}
                  tabIndex={prefs.readable === readable ? 0 : -1}
                  className={`${st.choice} ${prefs.readable === readable ? st.choiceOn : ''}`}
                  onClick={() => updatePrefs({ readable })}
                >
                  <strong className={readable ? st.lexend : ''}>{readable ? 'Aa Mais fácil de ler' : 'Padrão'}</strong>
                  <span>{readable ? 'Letras mais abertas (Lexend). Ajuda quem tem dislexia.' : 'Manrope, a letra do Paggo.'}</span>
                </button>
              ))}
            </div>
          </div>

          <div className={st.block}>
            <strong id="cfg-cores">Cores dos gráficos</strong>
            <span className={st.blockText}>Para quem tem dificuldade de ver algumas cores.</span>
            <div className={`${st.choices} ${st.palettes}`} role="radiogroup" aria-labelledby="cfg-cores" onKeyDown={onRadioKeys}>
              {PALETTE_OPTIONS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={prefs.palette === p.id}
                  tabIndex={prefs.palette === p.id ? 0 : -1}
                  className={`${st.choice} ${prefs.palette === p.id ? st.choiceOn : ''}`}
                  onClick={() => updatePrefs({ palette: p.id })}
                >
                  <span className={st.swatch} aria-hidden="true">
                    {CHART_PALETTES[p.id][dark ? 'dark' : 'light'].slice(0, 3).map((c) => (
                      <i key={c} style={{ background: c }} />
                    ))}
                  </span>
                  <strong>{p.name}</strong>
                  <span>{p.hint}</span>
                </button>
              ))}
            </div>
          </div>
        </motion.section>

        <div className={st.column}>
          {/* Meu dinheiro */}
          <motion.section {...fade(2)} className={st.card} aria-labelledby="cfg-dinheiro">
            <CardHead
              id="cfg-dinheiro"
              icon={<LuWallet size={18} />}
              title="Meu dinheiro"
              text="Usado no saldo, nos limites e no plano da IA."
            />
            <Row label="Renda principal" text="Salário, aposentadoria ou pensão.">
              <b className={st.money}>{brl(profile?.salary ?? 0)}</b>
              <Button variant="secondary" onClick={() => setDialog('income')} aria-label="Alterar a renda principal">
                Alterar
              </Button>
            </Row>
            <Row label="Extras" text="Bicos e outras entradas.">
              <b className={st.money}>{brl(profile?.extraIncome ?? 0)}</b>
              <Button variant="secondary" onClick={() => setDialog('income')} aria-label="Alterar os extras">
                Alterar
              </Button>
            </Row>
          </motion.section>

          {/* Avisos */}
          {!demo && (
            <motion.section {...fade(3)} className={st.card} aria-labelledby="cfg-avisos">
              <CardHead id="cfg-avisos" icon={<LuBell size={18} />} title="Avisos" text="Para não esquecer nenhum boleto." />
              <Row
                label="Lembretes no WhatsApp"
                text={user?.hasPhone ? `Ligados no número ${user.phoneMasked ?? ''}.` : 'Um dia antes de cada vencimento.'}
              >
                <span className={`${st.status} ${user?.hasPhone ? st.statusOn : ''}`}>{user?.hasPhone ? 'Ligado' : 'Desligado'}</span>
                <Button variant="secondary" onClick={() => setDialog('whatsapp')}>
                  {user?.hasPhone ? 'Trocar' : 'Ligar'}
                </Button>
              </Row>
            </motion.section>
          )}

          {/* Conta e segurança */}
          <motion.section {...fade(4)} className={st.card} aria-labelledby="cfg-conta">
            <CardHead id="cfg-conta" icon={<LuLock size={18} />} title="Conta e segurança" text={user?.email ?? ''} />
            {!demo && <LinkRow label="Trocar senha" onClick={() => setDialog('password')} />}
            <LinkRow label="Sair da conta" onClick={logout} />
            {!demo && (
              <LinkRow label="Excluir minha conta" text="Apaga seus dados para sempre." danger onClick={() => setDialog('delete')} />
            )}
          </motion.section>

          {/* Privacidade */}
          <motion.section {...fade(5)} className={st.card} aria-labelledby="cfg-privacidade">
            <CardHead id="cfg-privacidade" icon={<LuShield size={18} />} title="Privacidade" text="Seus dados são seus (LGPD)." />
            <LinkRow label="Termos de Uso" href={legalHref('termos')} />
            <LinkRow label="Política de Privacidade" href={legalHref('privacidade')} />
          </motion.section>
        </div>
      </div>

      <ProfileDialogs open={dialog} onClose={() => setDialog(null)} />
    </main>
  );
}
