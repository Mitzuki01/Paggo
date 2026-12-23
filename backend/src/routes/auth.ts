import { Router } from 'express';
import { z } from 'zod';
import { devAuthTokensAllowed, env, isGoogleMockAllowed } from '../config/env.js';
import { DEMO_ALIAS_EMAIL, DEMO_EMAIL } from '../data/demoSeed.js';
import { requireAuth, revokeToken, type AuthenticatedRequest } from '../middleware/auth.js';
import { loginRateLimit } from '../middleware/rateLimit.js';
import { clearSessionCookie } from '../middleware/sessionCookie.js';
import { toPublicUser, type UserStore } from '../repositories/userRepository.js';
import {
  signGoogleSignupToken,
  signPasswordResetToken,
  signEmailVerifyToken,
  signSessionToken,
  tokenExpiryMs,
  verifyEmailVerifyToken,
  verifyGoogleSignupToken,
  verifyPasswordResetToken,
} from '../utils/jwt.js';
import { encryptSensitive, hashIdentifier, hashPassword, verifyPassword } from '../utils/lgpd.js';
import { resetPasswordLink, sendMail, verifyEmailLink } from '../utils/mailer.js';
import { consultCpf } from '../utils/serpro.js';

/** CPF: 11 dígitos + dígitos verificadores (rejeita 111.111.111-11 e sequências). */
function isValidCpf(digits: string): boolean {
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false;
  const check = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len - 1; i++) sum += Number(digits[i]) * (len - i);
    const mod = (sum * 10) % 11 % 10;
    return mod === Number(digits[len - 1]);
  };
  return check(10) && check(11);
}

const registerSchema = z.object({
  name: z.string().trim().min(3, 'Informe seu nome completo.'),
  email: z.string().trim().email('E-mail inválido.').transform((v) => v.toLowerCase()),
  password: z.string().optional().default(''),
  cpf: z.string().transform((v) => v.replace(/\D/g, '')).refine(isValidCpf, 'CPF inválido.'),
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data de nascimento inválida.'),
  termsAcceptedAt: z.string().datetime().optional(),
  provider: z.enum(['email', 'google']).default('email'),
  /** Ticket emitido por /auth/google — obrigatório para provider 'google'. */
  signupToken: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('E-mail inválido.').transform((v) => v.toLowerCase()),
  password: z.string().default(''),
});

const forgotSchema = z.object({
  email: z.string().trim().email('E-mail inválido.').transform((v) => v.toLowerCase()),
});

const resetSchema = z.object({
  token: z.string().min(1, 'Link de redefinição inválido.'),
  password: z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres.'),
});

const googleSchema = z.object({
  idToken: z.string().min(1).optional(),
  accessToken: z.string().min(1).optional(),
  mockProfile: z
    .object({
      name: z.string().trim().min(1),
      email: z.string().trim().email().transform((v) => v.toLowerCase()),
      sub: z.string().optional(),
    })
    .optional(),
});

interface GoogleProfile {
  email: string;
  name: string;
  sub: string;
}

const requireClientId = () => {
  if (!env.googleClientId) throw new Error('Login com Google não configurado neste ambiente.');
  return env.googleClientId;
};

/**
 * ID token: o endpoint tokeninfo do Google valida assinatura e expiração;
 * aqui conferimos audience (GOOGLE_CLIENT_ID) e e-mail verificado.
 */
async function verifyGoogleIdToken(idToken: string): Promise<GoogleProfile> {
  const clientId = requireClientId();
  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
  if (!res.ok) throw new Error('Token do Google inválido ou expirado.');
  const data = (await res.json()) as {
    aud?: string;
    sub?: string;
    email?: string;
    email_verified?: string | boolean;
    name?: string;
  };
  if (data.aud !== clientId) throw new Error('Token do Google emitido para outro aplicativo.');
  if (data.email_verified !== 'true' && data.email_verified !== true) {
    throw new Error('A conta Google não tem um e-mail verificado.');
  }
  if (!data.email || !data.sub) throw new Error('A conta Google não informou um e-mail.');
  return { email: data.email.toLowerCase(), name: data.name || data.email.split('@')[0], sub: data.sub };
}

/** Access token: audience conferida pela tokeninfo; perfil lido da userinfo. */
async function verifyGoogleAccessToken(accessToken: string): Promise<GoogleProfile> {
  const clientId = requireClientId();
  const info = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`);
  if (!info.ok) throw new Error('Token do Google inválido ou expirado.');
  const meta = (await info.json()) as { aud?: string };
  if (meta.aud !== clientId) throw new Error('Token do Google emitido para outro aplicativo.');

  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error('Token do Google inválido ou expirado.');
  const data = (await res.json()) as {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
  };
  if (data.email_verified !== true) throw new Error('A conta Google não tem um e-mail verificado.');
  if (!data.email || !data.sub) throw new Error('A conta Google não informou um e-mail.');
  return { email: data.email.toLowerCase(), name: data.name || data.email.split('@')[0], sub: data.sub };
}

/** Resposta única do cadastro quando o e-mail ou o CPF já tem conta (não diz qual dos dois). */
export const REGISTER_CONFLICT_MESSAGE =
  'Não foi possível criar a conta com esses dados. Se você já tem conta no Paggo, entre ou use "Esqueci minha senha".';

export function createAuthRouter(store: UserStore): Router {
  const router = Router();

  // Não existem mais GET /check-email e /check-cpf: respondiam "tem conta / não tem" para qualquer um,
  // o que permitia descobrir quem usa o Paggo testando e-mails e CPFs (enumeração, LGPD).

  router.post('/register', async (req, res, next) => {
    try {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Dados de cadastro inválidos.' });
        return;
      }

      const data = parsed.data;
      if (data.provider === 'email' && data.password.length < 8) {
        res.status(400).json({ error: 'A senha precisa ter pelo menos 8 caracteres.' });
        return;
      }

      // Cadastro Google: e-mail, nome e sub vêm do ticket assinado por /auth/google,
      // nunca do corpo da requisição (que o cliente poderia forjar).
      let email = data.email;
      let name = data.name;
      let googleSub: string | null = null;
      if (data.provider === 'google') {
        if (!data.signupToken) {
          res.status(400).json({ error: 'Cadastro com Google exige o ticket emitido pelo login. Entre com Google de novo.' });
          return;
        }
        try {
          const claims = verifyGoogleSignupToken(data.signupToken);
          email = claims.email;
          name = claims.name;
          googleSub = claims.googleSub;
        } catch {
          res.status(401).json({ error: 'Sessão de cadastro expirada. Entre com Google de novo.' });
          return;
        }
      }

      // Validação oficial na Receita via Serpro — a v3 confere CPF + nascimento juntos.
      // Sem credenciais ou com o Serpro fora, vale o dígito verificador: o cadastro não trava.
      const serpro = await consultCpf(data.cpf, data.birthDate);
      if (serpro.status === 'not_found') {
        res.status(400).json({ error: 'CPF e data de nascimento não conferem na Receita Federal. Confere os dados?' });
        return;
      }
      if (serpro.status === 'irregular') {
        res.status(400).json({ error: 'Esse CPF está com pendência na Receita Federal.' });
        return;
      }
      if (serpro.status === 'unavailable' && env.serproConsumerKey) {
        console.warn('[paggo-backend] Serpro indisponível — CPF validado só pelo dígito verificador.');
      }

      // E-mail ou CPF já usado: a mesma resposta para os dois casos, sem dizer qual dado já existe
      // (assim o cadastro não serve para descobrir se um e-mail ou CPF tem conta).
      const cpfHash = hashIdentifier(data.cpf);
      const emailTaken = email === DEMO_EMAIL || email === DEMO_ALIAS_EMAIL || Boolean(await store.findByEmail(email));
      const cpfTaken = Boolean(await store.findByCpfHash(cpfHash));
      if (emailTaken || cpfTaken) {
        res.status(409).json({ error: REGISTER_CONFLICT_MESSAGE });
        return;
      }

      const passwordHash = data.provider === 'email' ? await hashPassword(data.password) : null;
      const user = await store.createUser({
        name,
        email,
        passwordHash,
        provider: data.provider,
        googleSub,
        cpfEncrypted: encryptSensitive(data.cpf),
        cpfHash,
        birthDateEncrypted: encryptSensitive(data.birthDate),
        termsAcceptedAt: data.termsAcceptedAt ? new Date(data.termsAcceptedAt) : new Date(),
      });

      const token = signSessionToken({ sub: user.id, email: user.email });
      res.status(201).json({ token, user: toPublicUser(user) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', loginRateLimit, async (req, res, next) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Informe e-mail e senha.' });
        return;
      }

      const { email, password } = parsed.data;

      // Login demo: só existe com ENABLE_DEMO=true e exige a senha de DEMO_PASSWORD (nunca fixa no código).
      if (
        env.enableDemo &&
        env.demoPassword.length > 0 &&
        (email === DEMO_EMAIL || email === DEMO_ALIAS_EMAIL) &&
        password === env.demoPassword
      ) {
        const demo = await store.upsertDemoUser();
        const token = signSessionToken({ sub: demo.id, email: demo.email, isDemo: true });
        res.json({ token, user: toPublicUser(demo) });
        return;
      }

      const found = await store.findByEmail(email);
      if (!found) {
        res.status(401).json({ error: 'E-mail ou senha incorretos.' });
        return;
      }

      if (found.passwordHash) {
        const valid = await verifyPassword(password, found.passwordHash);
        if (!valid) {
          res.status(401).json({ error: 'E-mail ou senha incorretos.' });
          return;
        }
      } else if (found.provider === 'google') {
        res.status(401).json({ error: 'Essa conta usa login com Google. Clique em "Entrar com Google".' });
        return;
      }

      const token = signSessionToken({ sub: found.id, email: found.email });
      res.json({ token, user: toPublicUser(found) });
    } catch (err) {
      next(err);
    }
  });

  router.post('/google', async (req, res, next) => {
    try {
      const parsed = googleSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Envie um accessToken do Google ou um perfil mock habilitado.' });
        return;
      }

      const { idToken, accessToken, mockProfile } = parsed.data;
      let profile: GoogleProfile;

      if (idToken) {
        profile = await verifyGoogleIdToken(idToken);
      } else if (accessToken) {
        profile = await verifyGoogleAccessToken(accessToken);
      } else if (mockProfile && isGoogleMockAllowed()) {
        profile = {
          email: mockProfile.email,
          name: mockProfile.name,
          sub: mockProfile.sub ?? `mock_google_${mockProfile.email}`,
        };
      } else {
        res.status(400).json({ error: 'Autenticação mock do Google desabilitada neste ambiente.' });
        return;
      }

      const existing = await store.findByEmail(profile.email);
      if (existing) {
        const token = signSessionToken({ sub: existing.id, email: existing.email });
        res.json({
          token,
          user: toPublicUser(existing),
          needsSignup: false,
        });
        return;
      }

      // Conta nova via Google: o ticket assinado garante que o passo 2 do cadastro
      // use o e-mail/nome/sub já verificados — o cliente não pode trocá-los.
      res.json({
        needsSignup: true,
        signupToken: signGoogleSignupToken({ email: profile.email, name: profile.name, googleSub: profile.sub }),
        profile: { email: profile.email, name: profile.name },
      });
    } catch (err) {
      if (err instanceof Error && err.message.includes('Google')) {
        res.status(401).json({ error: err.message });
        return;
      }
      next(err);
    }
  });

  router.post('/demo', async (_req, res, next) => {
    try {
      if (!env.enableDemo) {
        res.status(404).json({ error: 'Modo demonstração desabilitado neste ambiente.' });
        return;
      }
      const demo = await store.upsertDemoUser();
      const token = signSessionToken({ sub: demo.id, email: demo.email, isDemo: true });
      res.json({ token, user: toPublicUser(demo) });
    } catch (err) {
      next(err);
    }
  });

  router.get('/me', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.auth?.sub;
      if (!userId) {
        res.status(401).json({ error: 'Sessão inválida.' });
        return;
      }
      const user = await store.findById(userId);
      if (!user) {
        res.status(404).json({ error: 'Usuário não encontrado.' });
        return;
      }
      res.json({ user: toPublicUser(user) });
    } catch (err) {
      next(err);
    }
  });

  /** DELETE /account — direito de exclusão (LGPD art. 18): apaga a conta e todos os dados. */
  router.delete('/account', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.auth?.sub;
      if (!userId) {
        res.status(401).json({ error: 'Sessão inválida.' });
        return;
      }
      // A conta demo é compartilhada entre jurados — nunca pode ser excluída.
      if (req.auth?.isDemo) {
        res.status(403).json({ error: 'A conta de demonstração não pode ser excluída.' });
        return;
      }
      const user = await store.findById(userId);
      if (!user) {
        res.status(404).json({ error: 'Usuário não encontrado.' });
        return;
      }
      // Confirmação antes de apagar: conta com senha confere a senha;
      // conta Google (sem senha) confirma com o próprio e-mail.
      if (user.passwordHash) {
        const password = String(req.body?.password ?? '');
        if (!password || !(await verifyPassword(password, user.passwordHash))) {
          res.status(401).json({ error: 'Senha incorreta. Confira e tente de novo.' });
          return;
        }
      } else {
        const email = String(req.body?.email ?? '').trim().toLowerCase();
        if (email !== user.email.toLowerCase()) {
          res.status(400).json({ error: 'Digite seu e-mail para confirmar a exclusão.' });
          return;
        }
      }
      const deleted = await store.deleteUser(userId);
      if (!deleted) {
        res.status(404).json({ error: 'Usuário não encontrado.' });
        return;
      }
      if (req.rawToken) revokeToken(req.rawToken, tokenExpiryMs(req.rawToken));
      clearSessionCookie(req, res);
      res.json({ deleted: true });
    } catch (err) {
      next(err);
    }
  });

  /**
   * POST /send-verification — emite o ticket de confirmação de e-mail.
   * Com SMTP_URL envia o link por e-mail; sem SMTP (dev/teste) o ticket volta no corpo.
   */
  router.post('/send-verification', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      const user = req.auth?.sub ? await store.findById(req.auth.sub) : null;
      if (!user) {
        res.status(401).json({ error: 'Sessão inválida.' });
        return;
      }
      if (user.emailVerified) {
        res.json({ message: 'E-mail já confirmado.', alreadyVerified: true });
        return;
      }
      const token = signEmailVerifyToken({ sub: user.id, email: user.email });
      const sent = await sendMail(
        user.email,
        'Paggo — confirme seu e-mail',
        `Olá, ${user.name}!

Confirme seu e-mail no Paggo abrindo este link (vale por 24h):
${verifyEmailLink(token)}

Se não foi você, ignore este e-mail.`,
      );
      // Em dev/teste sem SMTP o ticket volta no corpo para o fluxo local continuar;
      // em produção (SMTP obrigatório) nunca sai por aqui nem vai para o log.
      if (!sent && devAuthTokensAllowed()) {
        res.json({ message: 'Link de confirmação gerado.', devVerifyToken: token });
        return;
      }
      res.json({ message: sent ? 'Enviamos o link de confirmação para seu e-mail.' : 'Link de confirmação gerado.' });
    } catch (err) {
      next(err);
    }
  });

  /** POST /verify-email — confirma o e-mail com o ticket de 24h. */
  router.post('/verify-email', requireAuth, async (req: AuthenticatedRequest, res, next) => {
    try {
      let payload;
      try {
        payload = verifyEmailVerifyToken(String(req.body?.token ?? ''));
      } catch {
        res.status(400).json({ error: 'Link de confirmação inválido ou expirado.' });
        return;
      }
      if (payload.sub !== req.auth?.sub) {
        res.status(403).json({ error: 'Este link pertence a outra conta.' });
        return;
      }
      await store.markEmailVerified(payload.sub);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  /** POST /logout — revoga o token atual (denylist) até a expiração natural dele. */
  router.post('/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.rawToken) revokeToken(req.rawToken, tokenExpiryMs(req.rawToken));
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  /**
   * Recuperação de senha: resposta genérica para não enumerar contas.
   * Com SMTP_URL envia o link por e-mail; sem SMTP (dev/teste) o ticket volta
   * no corpo para permitir o fluxo local. Produção exige SMTP (env.ts).
   */
  router.post('/forgot-password', async (req, res, next) => {
    try {
      const body = forgotSchema.parse(req.body);
      const user = await store.findByEmail(body.email);
      const generic = { message: 'Se este e-mail existir, enviaremos um link de redefinição.' };
      if (!user || !user.passwordHash) {
        res.json(generic);
        return;
      }
      const resetToken = signPasswordResetToken({ sub: user.id, email: user.email });
      const sent = await sendMail(
        user.email,
        'Paggo — redefinir sua senha',
        `Olá, ${user.name}!

Redefina sua senha abrindo este link (vale por 15 min):
${resetPasswordLink(resetToken)}

Se não foi você, ignore este e-mail — sua senha não muda.`,
      );
      // Dev/teste sem SMTP: ticket no corpo. Produção exige SMTP (env.ts) —
      // o token nunca aparece na resposta nem em log.
      if (!sent && devAuthTokensAllowed()) {
        res.json({ ...generic, devResetToken: resetToken });
        return;
      }
      res.json(generic);
    } catch (err) {
      next(err);
    }
  });

  /** Redefine a senha com ticket assinado de 15 min (uso único prático via janela curta). */
  router.post('/reset-password', async (req, res, next) => {
    try {
      const body = resetSchema.parse(req.body);
      let payload;
      try {
        payload = verifyPasswordResetToken(body.token);
      } catch {
        res.status(400).json({ error: 'Link de redefinição inválido ou expirado.' });
        return;
      }
      const user = await store.findById(payload.sub);
      if (!user || user.email !== payload.email) {
        res.status(400).json({ error: 'Link de redefinição inválido ou expirado.' });
        return;
      }
      const passwordHash = await hashPassword(body.password);
      await store.updatePassword(user.id, passwordHash);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
