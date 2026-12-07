import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { env } from './env.ts';
import { db } from './supabase.ts';
import { HttpError } from './errors.ts';

export const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

interface TokenPayload { sv: number; exp: number }

const b64 = (buf: Buffer | string) => Buffer.from(buf).toString('base64url');
const sign = (data: string) => crypto.createHmac('sha256', env.ownerTokenSecret).update(data).digest('base64url');

export function createOwnerToken(sessionVersion: number, now = Date.now()) {
  const exp = now + TOKEN_TTL_MS;
  const body = b64(JSON.stringify({ sv: sessionVersion, exp } satisfies TokenPayload));
  return { token: `${body}.${sign(body)}`, expiresAt: new Date(exp).toISOString() };
}

export function parseOwnerToken(token: string, now = Date.now()): TokenPayload | null {
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  const expected = Buffer.from(sign(body));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString()) as TokenPayload;
    if (typeof payload.sv !== 'number' || typeof payload.exp !== 'number' || payload.exp < now) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function getSessionVersion(): Promise<number> {
  const { data, error } = await db.from('owner_settings').select('session_version').eq('id', 1).single();
  if (error || !data) throw new HttpError(500, 'Owner settings are missing. Run the database seed.');
  return data.session_version;
}

/** True if the token is signed, unexpired and issued for the current private code. */
export async function verifyOwnerToken(token: string | undefined | null): Promise<boolean> {
  if (!token) return false;
  const payload = parseOwnerToken(token);
  if (!payload) return false;
  return payload.sv === (await getSessionVersion());
}

export async function requireOwner(req: Request, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!(await verifyOwnerToken(token))) {
      throw new HttpError(401, 'Please enter the owner code again.');
    }
    next();
  } catch (err) {
    next(err);
  }
}
