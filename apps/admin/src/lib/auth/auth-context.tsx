import { jwtDecode } from 'jwt-decode';
import { createContext, type ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import { client, getRouter, JWT_STORAGE_KEY } from '../api/client';

export interface AuthUser {
  id: number;
  email: string;
  display_name: string;
  avatar: string;
  is_admin: boolean;
}

interface JwtPayload {
  sub: string;
  email: string;
  exp: number;
  // Other backend-defined fields are present but not used by the SPA
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isLoading: boolean;
  isAdmin: boolean;
  signInWithGoogle: (idToken: string, accessToken?: string) => Promise<void>;
  checkAdmin: () => Promise<boolean>;
  signOut: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// ponytail: rebuild a User from a JWT payload. Mirrors the backend's GORM-to-JSON
// claim shape (email, sub = user id).
function userFromJwt(token: string): AuthUser | null {
  try {
    const payload = jwtDecode<JwtPayload & Record<string, any>>(token);
    if (!payload?.exp || payload.exp * 1000 < Date.now()) return null;
    return {
      id: Number(payload.sub ?? payload.user_id ?? payload.ID ?? 0),
      email: payload.email ?? '',
      display_name: payload.display_name ?? payload.name ?? payload.email ?? '',
      avatar: payload.avatar ?? payload.picture ?? '',
      is_admin: Boolean(payload.is_admin),
    };
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(JWT_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [user, setUser] = useState<AuthUser | null>(() => {
    try {
      const t = sessionStorage.getItem(JWT_STORAGE_KEY);
      return t ? userFromJwt(t) : null;
    } catch {
      return null;
    }
  });
  const [isLoading, setIsLoading] = useState(false);

  const signInWithGoogle = useCallback(async (idToken: string, accessToken?: string) => {
    setIsLoading(true);
    try {
      const { data, error } = await client.POST('/auth/google', {
        body: { id_token: idToken, access_token: accessToken },
      });
      if (!data) throw new Error(error?.error);
      try {
        sessionStorage.setItem(JWT_STORAGE_KEY, data.token);
      } catch {
        // ignore
      }
      setToken(data.token);
      setUser({
        id: data.user.ID,
        email: data.user.email,
        display_name: data.user.display_name,
        avatar: data.user.avatar,
        is_admin: data.user.is_admin,
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  const checkAdmin = useCallback(async (): Promise<boolean> => {
    try {
      const { data } = await client.GET('/api/auth/check-admin');
      return Boolean(data?.is_admin);
    } catch {
      return false;
    }
  }, []);

  const signOut = useCallback(() => {
    try {
      sessionStorage.removeItem(JWT_STORAGE_KEY);
    } catch {
      // ignore
    }
    setToken(null);
    setUser(null);
    const router = getRouter();
    if (router) {
      router.navigate({ to: '/login' });
    } else if (typeof window !== 'undefined') {
      window.location.href = '/login';
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      token,
      isLoading,
      isAdmin: Boolean(user?.is_admin),
      signInWithGoogle,
      checkAdmin,
      signOut,
    }),
    [user, token, isLoading, signInWithGoogle, checkAdmin, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
