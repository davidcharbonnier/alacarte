import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { $api, client } from './api';
import { connection } from './connection';
import { signInWithGoogle, signOutOfGoogle } from './google';
import { isExpired, sessionEffect } from './session';
import { SignInError } from './sign-in-error';
import { persister } from './storage';
import { deleteToken, getToken, setToken } from './token';

type Auth = {
  /** `undefined` until the stored token has been read and validated. */
  token: string | null | undefined;
  /** Signed in with an incomplete profile: the API answers `403 Profile setup required`. */
  setupRequired: boolean;
  /** The setup screen calls this once `/profile/complete` succeeded. */
  profileCompleted: () => void;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
};

const VALIDATE_TIMEOUT_MS = 30_000;

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [token, setTokenState] = useState<string | null | undefined>(undefined);
  const [setupRequired, setSetupRequired] = useState(false);

  const signOut = useCallback(async () => {
    await deleteToken();
    await signOutOfGoogle().catch(() => {}); // a failing Google sign-out is ignored (AUTH-12)
    queryClient.clear();
    persister.removeClient();
    setSetupRequired(false);
    setTokenState(null);
  }, [queryClient]);

  // A 401 sends the user back to sign-in (AUTH-14); the setup 403 sends them to /setup.
  // Registered before the restore below, which validates through this client.
  useEffect(() => {
    const middleware = {
      async onResponse({ response }: { response: Response }) {
        const body =
          response.status === 403
            ? await response
                .clone()
                .json()
                .catch(() => null)
            : null;
        const effect = sessionEffect(response.status, body);
        if (effect === 'sign-out') void signOut();
        if (effect === 'setup') setSetupRequired(true);
      },
    };
    client.use(middleware);
    return () => client.eject(middleware);
  }, [signOut]);

  // AUTH-08/09: validate on start and, for AUTH-10, again when connectivity returns. 401 and the
  // setup 403 are handled by the middleware; any other failure (offline, timeout) keeps the
  // session (D-15). React Native's HTTP client has no timeout: bound the wait (CACHE-05).
  const validate = useCallback(async () => {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), VALIDATE_TIMEOUT_MS);
    const me = await client.GET('/api/user/me', { signal: abort.signal }).catch(() => null);
    clearTimeout(timer);
    if (abort.signal.aborted) connection.transportError(); // OFF-04: a timed-out call re-checks
    if (me?.data)
      queryClient.setQueryData($api.queryOptions('get', '/api/user/me').queryKey, me.data);
    return me?.response.status !== 401;
  }, [queryClient]);

  useEffect(() => {
    (async () => {
      const stored = await getToken().catch(() => null); // unreadable (lost Keystore key): signed out
      if (!stored) return setTokenState(null);
      if (isExpired(stored)) return signOut(); // D-02
      if (await validate()) setTokenState(stored); // false: 401, the middleware signs out
    })();
  }, [signOut, validate]);

  // AUTH-10: coming back online while signed in re-validates the same way.
  const net = useSyncExternalStore(connection.subscribe, connection.getState);
  const prevNet = useRef(net);
  useEffect(() => {
    const was = prevNet.current;
    prevNet.current = net;
    if (net === 'online' && (was === 'networkOffline' || was === 'serverOffline') && token)
      void validate();
  }, [net, token, validate]);

  const signIn = useCallback(async () => {
    const google = await signInWithGoogle();
    if (!google) return;
    const { data, error } = await client.POST('/auth/google', {
      body: { id_token: google.idToken, access_token: google.accessToken },
    });
    if (!data) throw new SignInError(error?.error);
    await setToken(data.token);
    queryClient.setQueryData($api.queryOptions('get', '/api/user/me').queryKey, data.user);
    setSetupRequired(!data.user.display_name || !data.user.profile_completed);
    setTokenState(data.token);
  }, [queryClient]);

  const profileCompleted = useCallback(() => setSetupRequired(false), []);

  const value = useMemo(
    () => ({ token, setupRequired, profileCompleted, signIn, signOut }),
    [token, setupRequired, profileCompleted, signIn, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): Auth {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth must be used inside <AuthProvider>');
  return auth;
}
