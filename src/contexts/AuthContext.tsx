'use client';

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react';

interface AuthUser {
  id: string;
  phone: string;
  displayName: string | null;
  role: 'USER' | 'ADMIN' | 'MODERATOR';
  isVerified: boolean;
  avatarUrl: string | null;
  city: string | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (user: AuthUser, token: string) => void;
  logout: () => Promise<void>;
  refreshToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// Store access token in memory only (not localStorage — XSS protection)
let memoryToken: string | null = null;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const login = useCallback((userData: AuthUser, token: string) => {
    memoryToken = token;
    setUser(userData);
    setAccessToken(token);
  }, []);

  const logout = useCallback(async () => {
    memoryToken = null;
    setUser(null);
    setAccessToken(null);

    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    } catch {
      // Ignore logout errors
    }
  }, []);

  const refreshToken = useCallback(async (): Promise<string | null> => {
    try {
      const response = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'include', // Send httpOnly cookie
      });

      if (!response.ok) {
        memoryToken = null;
        setUser(null);
        setAccessToken(null);
        return null;
      }

      const { data } = await response.json();
      memoryToken = data.accessToken;
      setAccessToken(data.accessToken);
      return data.accessToken;
    } catch {
      return null;
    }
  }, []);

  // On mount: try to refresh session from httpOnly cookie
  useEffect(() => {
    refreshToken().finally(() => setIsLoading(false));
  }, [refreshToken]);

  // Auto-refresh token 1 minute before it expires (access token = 15 min)
  useEffect(() => {
    if (!accessToken) return;

    const refreshIntervalMs = 14 * 60 * 1000; // 14 minutes
    const timer = setInterval(() => refreshToken(), refreshIntervalMs);
    return () => clearInterval(timer);
  }, [accessToken, refreshToken]);

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken,
        isLoading,
        isAuthenticated: !!user,
        login,
        logout,
        refreshToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

/** Get current access token from memory (for API calls) */
export function getMemoryToken(): string | null {
  return memoryToken;
}
