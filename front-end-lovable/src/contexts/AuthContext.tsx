import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { User, validateSession, logout as authLogout, login as authLogin, signup as authSignup, getSessionToken } from '@/lib/auth';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    const result = await validateSession();
    if (result.valid && result.user) {
      setUser(result.user);
    } else {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    const initAuth = async () => {
      const token = getSessionToken();
      if (token) {
        await refreshSession();
      }
      setIsLoading(false);
    };

    initAuth();
  }, [refreshSession]);

  const login = async (email: string, password: string) => {
    const result = await authLogin(email, password);
    setUser(result.user);
  };

  const signup = async (email: string, password: string) => {
    const result = await authSignup(email, password);
    setUser(result.user);
  };

  const logout = async () => {
    await authLogout();
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: !!user,
        login,
        signup,
        logout,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
