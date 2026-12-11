import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export interface SessionTokenPayload {
  sub: string;
  email: string;
  isDemo?: boolean;
}

/**
 * Cada tipo de token tem uma `audience` própria: um ticket de e-mail ou de
 * redefinição vaza e não abre sessão — a verificação cruzada sempre falha.
 */
const SESSION_AUDIENCE = 'paggo-session';
const GOOGLE_SIGNUP_AUDIENCE = 'paggo-google-signup';
const PASSWORD_RESET_AUDIENCE = 'paggo-password-reset';
const EMAIL_VERIFY_AUDIENCE = 'paggo-email-verify';

export function signSessionToken(payload: SessionTokenPayload): string {
  return jwt.sign(payload, env.jwtSecret, { expiresIn: '7d', audience: SESSION_AUDIENCE });
}

/** Expiração (ms epoch) embutida no token — usada para limpar a denylist. */
export function tokenExpiryMs(token: string): number {
  const decoded = jwt.decode(token);
  const exp = typeof decoded === 'object' && decoded ? decoded.exp : undefined;
  return typeof exp === 'number' ? exp * 1000 : Date.now() + 7 * 24 * 3600 * 1000;
}

export function verifySessionToken(token: string): SessionTokenPayload {
  const decoded = jwt.verify(token, env.jwtSecret, { audience: SESSION_AUDIENCE });
  // Tickets de uso único (redefinir senha, confirmar e-mail, cadastro Google) carregam
  // `purpose` e sub/email — sem este corte eles valeriam como sessão.
  if (typeof decoded === 'string' || !decoded.sub || typeof decoded.email !== 'string' || decoded.purpose) {
    throw new Error('Token de sessão inválido.');
  }
  return {
    sub: decoded.sub,
    email: decoded.email,
    isDemo: Boolean(decoded.isDemo),
  };
}

const GOOGLE_SIGNUP_PURPOSE = 'google-signup';

export interface GoogleSignupPayload {
  email: string;
  name: string;
  googleSub: string;
}

/**
 * Ticket de cadastro emitido por /auth/google quando needsSignup=true.
 * Curto (15 min) e marcado por `purpose` para não valer como sessão.
 */
export function signGoogleSignupToken(payload: GoogleSignupPayload): string {
  return jwt.sign({ ...payload, purpose: GOOGLE_SIGNUP_PURPOSE }, env.jwtSecret, { expiresIn: '15m', audience: GOOGLE_SIGNUP_AUDIENCE });
}

export function verifyGoogleSignupToken(token: string): GoogleSignupPayload {
  const decoded = jwt.verify(token, env.jwtSecret, { audience: GOOGLE_SIGNUP_AUDIENCE });
  if (
    typeof decoded === 'string' ||
    decoded.purpose !== GOOGLE_SIGNUP_PURPOSE ||
    typeof decoded.email !== 'string' ||
    typeof decoded.name !== 'string' ||
    typeof decoded.googleSub !== 'string'
  ) {
    throw new Error('Ticket de cadastro inválido.');
  }
  return { email: decoded.email, name: decoded.name, googleSub: decoded.googleSub };
}

const PASSWORD_RESET_PURPOSE = 'password-reset';

export interface PasswordResetPayload {
  sub: string;
  email: string;
}

/**
 * Ticket de redefinição de senha emitido por /auth/forgot-password.
 * Curto (15 min) e marcado por `purpose` para não valer como sessão.
 */
export function signPasswordResetToken(payload: PasswordResetPayload): string {
  return jwt.sign({ ...payload, purpose: PASSWORD_RESET_PURPOSE }, env.jwtSecret, { expiresIn: '15m', audience: PASSWORD_RESET_AUDIENCE });
}

const EMAIL_VERIFY_PURPOSE = 'email-verify';

/** Link de confirmação de e-mail — válido por 24h e marcado por `purpose`. */
export function signEmailVerifyToken(payload: PasswordResetPayload): string {
  return jwt.sign({ ...payload, purpose: EMAIL_VERIFY_PURPOSE }, env.jwtSecret, { expiresIn: '24h', audience: EMAIL_VERIFY_AUDIENCE });
}

export function verifyEmailVerifyToken(token: string): PasswordResetPayload {
  const decoded = jwt.verify(token, env.jwtSecret, { audience: EMAIL_VERIFY_AUDIENCE });
  if (
    typeof decoded === 'string' ||
    decoded.purpose !== EMAIL_VERIFY_PURPOSE ||
    typeof decoded.sub !== 'string' ||
    typeof decoded.email !== 'string'
  ) {
    throw new Error('Link de confirmação inválido ou expirado.');
  }
  return { sub: decoded.sub, email: decoded.email };
}

export function verifyPasswordResetToken(token: string): PasswordResetPayload {
  const decoded = jwt.verify(token, env.jwtSecret, { audience: PASSWORD_RESET_AUDIENCE });
  if (
    typeof decoded === 'string' ||
    decoded.purpose !== PASSWORD_RESET_PURPOSE ||
    typeof decoded.sub !== 'string' ||
    typeof decoded.email !== 'string'
  ) {
    throw new Error('Ticket de redefinição inválido ou expirado.');
  }
  return { sub: decoded.sub, email: decoded.email };
}
