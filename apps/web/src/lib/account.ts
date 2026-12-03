import { HttpError } from '@alacarte/domain';
import { client } from './api';

const FLAG = 'account_deleted';
const DELETE_TIMEOUT_MS = 30_000;

/** SET-08: `DELETE /api/user/me`; rejects when it failed (the dialog stays open to retry). */
export async function deleteAccount() {
  const { response } = await client.DELETE('/api/user/me', {
    signal: AbortSignal.timeout(DELETE_TIMEOUT_MS),
  });
  if (!response.ok) throw new HttpError(response.status);
}

// Sign-out reloads the page, which would drop the `accountDeleted` toast: /auth shows it once.
export function flagAccountDeleted() {
  try {
    sessionStorage.setItem(FLAG, '1');
  } catch {
    // storage unavailable: no toast
  }
}

export function takeAccountDeleted(): boolean {
  try {
    const flagged = sessionStorage.getItem(FLAG) === '1';
    sessionStorage.removeItem(FLAG);
    return flagged;
  } catch {
    return false;
  }
}
