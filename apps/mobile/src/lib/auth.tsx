import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { $api, client } from './api';
import { signInWithGoogle, signOutOfGoogle } from './google';
import { persister } from './storage';
import { deleteToken, getToken, setToken } from './token';

type Auth = {
  /** `undefined` until the stored token has been read. */
  token: string | null | undefined;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [token, setTokenState] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    getToken()
      .catch(() => null) // unreadable token (e.g. lost Keystore key): fall back to the sign-in screen
      .then(setTokenState);
  }, []);

  const signOut = useCallback(async () => {
    await deleteToken();
    await signOutOfGoogle().catch(() => {}); // a failing Google sign-out is ignored (AUTH-12)
    queryClient.clear();
    persister.removeClient();
    setTokenState(null);
  }, [queryClient]);

  // An expired or revoked JWT sends the user back to sign-in (AUTH-14).
  useEffect(() => {
    const middleware = {
      onResponse({ response }: { response: Response }) {
        if (response.status === 401) void signOut();
      },
    };
    client.use(middleware);
    return () => client.eject(middleware);
  }, [signOut]);

  const signIn = useCallback(async () => {
    const google = await signInWithGoogle();
    if (!google) return;
    const { data, error } = await client.POST('/auth/google', {
      body: { id_token: google.idToken, access_token: google.accessToken },
    });
    if (!data) throw new Error(error?.error ?? 'Sign-in failed');
    await setToken(data.token);
    queryClient.setQueryData($api.queryOptions('get', '/api/user/me').queryKey, data.user);
    setTokenState(data.token);
  }, [queryClient]);

  const value = useMemo(() => ({ token, signIn, signOut }), [token, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside <AuthProvider>');
  return auth;
}
