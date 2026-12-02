import { isExpired, sessionEffect } from './session';

const jwt = (payload: object) =>
  `h.${btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}.s`;
const NOW = 1_000_000_000_000;

describe('isExpired', () => {
  it('is false before exp and true at or after it', () => {
    expect(isExpired(jwt({ exp: NOW / 1000 + 60 }), NOW)).toBe(false);
    expect(isExpired(jwt({ exp: NOW / 1000 }), NOW)).toBe(true);
    expect(isExpired(jwt({ exp: NOW / 1000 - 1 }), NOW)).toBe(true);
  });

  it('treats a token without a numeric exp, or that is not a JWT, as expired', () => {
    expect(isExpired(jwt({ user_id: 1 }), NOW)).toBe(true);
    expect(isExpired(jwt({ exp: '9999999999' }), NOW)).toBe(true);
    expect(isExpired('not-a-jwt', NOW)).toBe(true);
    expect(isExpired('a.%%%.c', NOW)).toBe(true);
  });
});

describe('sessionEffect', () => {
  it('signs out on 401', () => expect(sessionEffect(401, null)).toBe('sign-out'));

  it('routes the setup 403 to /setup', () =>
    expect(sessionEffect(403, { error: 'Profile setup required' })).toBe('setup'));

  it('ignores other 403s, other statuses and unreadable bodies', () => {
    expect(sessionEffect(403, { error: 'Admin access required' })).toBeNull();
    expect(sessionEffect(403, null)).toBeNull();
    expect(sessionEffect(500, { error: 'Profile setup required' })).toBeNull();
    expect(sessionEffect(200, null)).toBeNull();
  });
});
