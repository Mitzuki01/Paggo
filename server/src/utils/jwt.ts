import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export interface SessionTokenPayload {
  sub: string;
  email: string;
  isDemo?: boolean;
}

export function signSessionToken(payload: SessionTokenPayload): string {
  return jwt.sign(payload, env.jwtSecret, { expiresIn: '7d' });
}

export function verifySessionToken(token: string): SessionTokenPayload {
  const decoded = jwt.verify(token, env.jwtSecret);
  if (typeof decoded === 'string' || !decoded.sub || typeof decoded.email !== 'string') {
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
  return jwt.sign({ ...payload, purpose: GOOGLE_SIGNUP_PURPOSE }, env.jwtSecret, { expiresIn: '15m' });
}

export function verifyGoogleSignupToken(token: string): GoogleSignupPayload {
  const decoded = jwt.verify(token, env.jwtSecret);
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
