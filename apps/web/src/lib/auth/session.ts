const KEY = 'jwt_token';
const NAME_KEY = 'full_name';

// shortcut: sessionStorage (per tab, gone on close, readable by any script on the origin), D-06 minimum; upgrade with a refresh strategy
function isExpired(token: string): boolean {
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload)).exp * 1000 <= Date.now();
  } catch {
    return true; // not a JWT: treat as expired
  }
}

/** Stored JWT, or null when missing or expired (D-02). */
export function getToken(): string | null {
  try {
    const token = sessionStorage.getItem(KEY);
    if (!token) return null;
    if (!isExpired(token)) return token;
    sessionStorage.removeItem(KEY);
  } catch {
    // storage unavailable: signed out
  }
  return null;
}

export function setToken(token: string) {
  sessionStorage.setItem(KEY, token);
}

// The profile-setup prefill (PROF-03): an incomplete profile cannot read /api/user/me (403), so the Google full name from the sign-in response is kept for the tab.
export function setFullName(name: string) {
  sessionStorage.setItem(NAME_KEY, name);
}

export function getFullName(): string {
  try {
    return sessionStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

/** Drops the JWT and reloads on /auth, which also clears every in-memory cache. */
export function signOut() {
  try {
    sessionStorage.removeItem(KEY);
    sessionStorage.removeItem(NAME_KEY);
  } catch {
    // storage unavailable: nothing to remove
  }
  location.assign('/auth');
}
