import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import type { PublicUser } from '../shared/facegramDomain';
import {
  apiGetMe,
  apiLogin,
  apiLogout,
  apiRegister,
  setApiAuthToken,
} from '../lib/api';

interface AuthContextValue {
  user: PublicUser | null;
  token: string | null;
  isAuthenticated: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (payload: {
    full_name: string;
    username: string;
    bio: string;
    password: string;
    is_private: boolean;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  setUser: (user: PublicUser | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [token, setToken] = useState<string | null>(null);

  const login = useCallback(async (username: string, password: string) => {
    const res = await apiLogin({ username, password });
    setApiAuthToken(res.token);
    setToken(res.token);
    setUser(res.user);
  }, []);

  const register = useCallback(
    async (payload: {
      full_name: string;
      username: string;
      bio: string;
      password: string;
      is_private: boolean;
    }) => {
      const res = await apiRegister(payload);
      setApiAuthToken(res.token);
      setToken(res.token);
      setUser(res.user);
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      if (token) {
        await apiLogout();
      }
    } catch {
      // Ignore network errors on logout and clear local session state
    } finally {
      setApiAuthToken(null);
      setToken(null);
      setUser(null);
    }
  }, [token]);

  const refreshMe = useCallback(async () => {
    if (!token) return;
    const profile = await apiGetMe();
    setUser(profile.user);
  }, [token]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(user && token),
        login,
        register,
        logout,
        refreshMe,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
