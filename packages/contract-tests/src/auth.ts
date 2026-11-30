import { createHmac, randomUUID } from 'node:crypto';
import { db } from './db';
import { env } from './env';

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');

/** HS256 JWT with the claims the Go API issues (`utils/jwt.go`). */
export function signJwt(claims: Record<string, unknown>, secret = env.jwtSecret) {
  const data = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(claims)}`;
  return `${data}.${createHmac('sha256', secret).update(data).digest('base64url')}`;
}

export function tokenFor(
  u: { id: number; email: string; displayName: string },
  overrides: Record<string, unknown> = {},
  secret?: string,
) {
  const now = Math.floor(Date.now() / 1000);
  return signJwt(
    {
      user_id: u.id,
      email: u.email,
      display_name: u.displayName,
      iss: 'alacarte-api',
      sub: String(u.id),
      iat: now,
      exp: now + 3600,
      ...overrides,
    },
    secret,
  );
}

export const uid = () => randomUUID().slice(0, 8);

export type TestUser = {
  id: number;
  email: string;
  displayName: string;
  token: string;
};

type UserOptions = {
  admin?: boolean;
  profileCompleted?: boolean;
  discoverable?: boolean;
  displayName?: string;
  email?: string;
};

/** Inserts a user row (random identity per call) and returns it with a valid JWT. */
export async function createUser(o: UserOptions = {}): Promise<TestUser> {
  const s = uid();
  const email = o.email ?? `user-${s}@contract.test`;
  const displayName = o.displayName ?? `User ${s}`;
  const { rows } = await db().query<{ id: string }>(
    `INSERT INTO users (created_at, updated_at, google_id, email, full_name, avatar, display_name,
                        discoverable, profile_completed, is_admin, last_login_at)
     VALUES (now(), now(), $1, $2, $3, '', $4, $5, $6, $7, now()) RETURNING id`,
    [
      `google-${s}`,
      email,
      displayName,
      displayName,
      o.discoverable ?? true,
      o.profileCompleted ?? true,
      o.admin ?? false,
    ],
  );
  const user = { id: Number(rows[0].id), email, displayName };
  return { ...user, token: tokenFor(user) };
}

export const createAdmin = () => createUser({ admin: true });

/**
 * The shared `INITIAL_ADMIN_EMAIL` user (its email is unique, so one row serves every test).
 * Every call resets `is_admin`: tests that need it must live in one file (files run in parallel).
 */
export async function initialAdmin(isAdmin = true): Promise<TestUser> {
  const displayName = 'Initial Admin';
  const { rows } = await db().query<{ id: string }>(
    `INSERT INTO users (created_at, updated_at, google_id, email, full_name, avatar, display_name,
                        discoverable, profile_completed, is_admin, last_login_at)
     VALUES (now(), now(), 'google-initial-admin', $1, $2, '', $2, true, true, $3, now())
     ON CONFLICT (email) DO UPDATE SET is_admin = EXCLUDED.is_admin RETURNING id`,
    [env.initialAdminEmail, displayName, isAdmin],
  );
  const user = { id: Number(rows[0].id), email: env.initialAdminEmail, displayName };
  return { ...user, token: tokenFor(user) };
}
