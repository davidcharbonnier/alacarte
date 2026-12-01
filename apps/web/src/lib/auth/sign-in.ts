import { client } from '../api';
import { setToken } from './session';

/** Exchanges a Google ID token for the API's JWT (`POST /auth/google`) and stores it. */
export async function signInWithIdToken(idToken: string) {
  const { data, error } = await client.POST('/auth/google', { body: { id_token: idToken } });
  if (!data) throw new Error(error?.error);
  setToken(data.token);
}
