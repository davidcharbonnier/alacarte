import { client } from '../api';
import { setFullName, setToken } from './session';

/** The API answered the sign-in with an error: its message is safe to show (D-19). */
export class SignInError extends Error {}

/** Exchanges a Google ID token for the API's JWT (`POST /auth/google`) and stores it. */
export async function signInWithIdToken(idToken: string) {
  const { data, error } = await client.POST('/auth/google', { body: { id_token: idToken } });
  if (!data) throw new SignInError(error?.error);
  setToken(data.token);
  setFullName(data.user.full_name);
}
