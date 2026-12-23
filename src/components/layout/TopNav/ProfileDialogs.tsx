import { useState } from 'react';
import { LuCheck, LuTrash2 } from 'react-icons/lu';
import { useAuth } from '../../../context/AuthContext';
import { activeProfile } from '../../../data/defaultFinancialProfile';
import { deleteAccountRemote, forgotPasswordRemote, resetPasswordRemote } from '../../../services/authService';
import { Modal } from '../../ui/Modal';
import { AmountField } from '../../ui/AmountField';
import txStyles from '../../../pages/Transactions/Transactions.module.css';

export type ProfileDialog = 'income' | 'password' | 'delete' | 'whatsapp' | null;

/**
 * Janelas do menu do perfil (topo): mudar a renda do mês, trocar a senha e excluir a conta.
 * Substituem o `window.confirm` do navegador, que alguns navegadores bloqueiam e que destoa do app.
 */
export function ProfileDialogs({ open, onClose }: { open: ProfileDialog; onClose: () => void }) {
  if (open === 'income') return <IncomeDialog onClose={onClose} />;
  if (open === 'password') return <PasswordDialog onClose={onClose} />;
  if (open === 'delete') return <DeleteDialog onClose={onClose} />;
  if (open === 'whatsapp') return <WhatsAppDialog onClose={onClose} />;
  return null;
}

/** Renda do perfil (salário + extras): usada nos limites sugeridos, no plano da IA e nos próximos meses. */
function IncomeDialog({ onClose }: { onClose: () => void }) {
  const { user, saveFinancialProfile } = useAuth();
  const profile = activeProfile(user);
  const [salary, setSalary] = useState(Math.round(profile.salary * 100));
  const [extra, setExtra] = useState(Math.round(profile.extraIncome * 100));
  const [tried, setTried] = useState(false);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (salary + extra <= 0) return;
    void saveFinancialProfile({ ...profile, salary: salary / 100, extraIncome: extra / 100 });
    onClose();
  };

  return (
    <Modal title="Minha renda por mês" onClose={onClose} size="sm">
      <form onSubmit={save} noValidate>
        <AmountField id="profile-salary" label="Salário ou renda principal" cents={salary} onCentsChange={setSalary} />
        <div style={{ height: '0.75em' }} />
        <AmountField id="profile-extra" label="Extras (bicos, pensão…)" cents={extra} onCentsChange={setExtra} />
        {tried && salary + extra <= 0 && (
          <p className={txStyles.errorText} role="alert">
            Informe quanto entra por mês.
          </p>
        )}
        <p style={{ fontSize: '0.9em', opacity: 0.8, margin: '0.9em 0' }}>
          Vale para os limites sugeridos, o plano da IA e os próximos meses. O que já entrou neste mês continua em
          Transações.
        </p>
        <div className={txStyles.formActions}>
          <button type="button" className={txStyles.btnGhost} onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className={txStyles.btnPrimary}>
            <LuCheck size={18} /> Salvar renda
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** Nova senha: pede o link de redefinição e, em desenvolvimento (sem e-mail configurado), já aplica. */
function PasswordDialog({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const strong = password.length >= 8 && /[a-z]/i.test(password) && /\d/.test(password);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!strong) return setMsg({ ok: false, text: 'A senha precisa ter 8 caracteres ou mais, com letra e número.' });
    if (password !== repeat) return setMsg({ ok: false, text: 'As senhas não são iguais.' });
    setBusy(true);
    try {
      const token = await forgotPasswordRemote(user.email);
      if (token) {
        await resetPasswordRemote(token, password);
        setMsg({ ok: true, text: 'Senha trocada! Use a nova senha no próximo login.' });
      } else {
        setMsg({ ok: true, text: `Enviamos um link para ${user.email}. Abra o e-mail para confirmar a nova senha.` });
      }
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Não deu para trocar a senha agora. Tente de novo.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Trocar senha" onClose={onClose} size="sm">
      {user?.provider === 'google' ? (
        <p>Você entra com o Google, então a senha é a da sua conta Google.</p>
      ) : (
        <form onSubmit={save} noValidate style={{ display: 'grid', gap: '0.75em' }}>
          <label className={txStyles.metaField}>
            Nova senha
            <input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <label className={txStyles.metaField}>
            Repita a nova senha
            <input type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} />
          </label>
          {msg && (
            <p className={msg.ok ? undefined : txStyles.errorText} role={msg.ok ? 'status' : 'alert'}>
              {msg.text}
            </p>
          )}
          <div className={txStyles.formActions}>
            <button type="button" className={txStyles.btnGhost} onClick={onClose}>
              {msg?.ok ? 'Fechar' : 'Cancelar'}
            </button>
            {!msg?.ok && (
              <button type="submit" className={txStyles.btnPrimary} disabled={busy}>
                <LuCheck size={18} /> Trocar senha
              </button>
            )}
          </div>
        </form>
      )}
    </Modal>
  );
}

/**
 * WhatsApp dos lembretes: número com DDD para receber os avisos de boletos
 * (diários, automáticos) e de metas (botão "Criar lembrete" do Dashboard).
 * O número fica criptografado no servidor; aqui só aparece mascarado.
 */
function WhatsAppDialog({ onClose }: { onClose: () => void }) {
  const { user, saveWhatsAppPhone } = useAuth();
  const [phone, setPhone] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const trimmed = phone.trim();
      // Campo vazio = remover o número e desligar os lembretes.
      await saveWhatsAppPhone(trimmed);
      setMsg({
        ok: true,
        text: trimmed
          ? 'Pronto! Você vai receber os lembretes nesse WhatsApp.'
          : 'WhatsApp removido. Você não recebe mais lembretes.',
      });
      setPhone('');
    } catch (err) {
      setMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Não consegui salvar agora. Tente de novo.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Lembretes no WhatsApp" onClose={onClose} size="sm">
      <form onSubmit={save} noValidate style={{ display: 'grid', gap: '0.75em' }}>
        <p style={{ fontSize: '0.9em', opacity: 0.85, margin: 0 }}>
          {user?.phoneMasked
            ? `WhatsApp atual: ${user.phoneMasked}. Digite um novo número para trocar, ou deixe vazio para remover.`
            : 'Digite seu WhatsApp com DDD para receber lembretes de boletos e das suas metas. Sem número cadastrado, os lembretes vão por e-mail.'}
        </p>
        <label className={txStyles.metaField}>
          WhatsApp com DDD
          <input
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="(11) 99999-8888"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </label>
        {msg && (
          <p className={msg.ok ? undefined : txStyles.errorText} role={msg.ok ? 'status' : 'alert'}>
            {msg.text}
          </p>
        )}
        <p style={{ fontSize: '0.8em', opacity: 0.7, margin: 0 }}>
          Usamos seu número só para enviar os lembretes que você pedir. Nada de propaganda.
        </p>
        <div className={txStyles.formActions}>
          <button type="button" className={txStyles.btnGhost} onClick={onClose}>
            {msg?.ok ? 'Fechar' : 'Cancelar'}
          </button>
          {!msg?.ok && (
            <button type="submit" className={txStyles.btnPrimary} disabled={busy}>
              <LuCheck size={18} /> {busy ? 'Salvando…' : 'Salvar WhatsApp'}
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}

/** Excluir a conta (LGPD): confirmação dentro do app, com o que vai ser apagado escrito por extenso. */
function DeleteDialog({ onClose }: { onClose: () => void }) {
  const { logout } = useAuth();
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try {
      await deleteAccountRemote();
    } catch {
      /* mesmo se a API falhar, a sessão local é encerrada abaixo */
    }
    logout();
  };

  return (
    <Modal title="Excluir minha conta" onClose={onClose} role="alertdialog" size="sm">
      <p>
        Isso apaga <b>todos os seus dados</b>: transações, boletos, limites e metas. <b>Não dá para desfazer.</b>
      </p>
      <div className={txStyles.formActions} style={{ marginTop: '1em' }}>
        <button type="button" className={txStyles.btnGhost} onClick={onClose}>
          Não, manter
        </button>
        <button type="button" className={txStyles.btnDanger} onClick={confirm} disabled={busy}>
          <LuTrash2 size={17} /> Sim, excluir
        </button>
      </div>
    </Modal>
  );
}
