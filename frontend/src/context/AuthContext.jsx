import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import api, { setAuthToken } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [authLoading, setAuthLoading] = useState(false);

  const applySession = useCallback((nextToken, nextUser) => {
    setAuthToken(nextToken);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  const login = useCallback(
    async ({ email, password }) => {
      setAuthLoading(true);
      try {
        const res = await api.post('/api/auth/login', { email, password });
        applySession(res.data.token, res.data.user);
        return res.data.user;
      } finally {
        setAuthLoading(false);
      }
    },
    [applySession]
  );

  const register = useCallback(
    async (payload) => {
      setAuthLoading(true);
      try {
        const isFormData = typeof FormData !== 'undefined' && payload instanceof FormData;
        const res = await api.post(
          '/api/auth/register',
          payload,
          isFormData ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined
        );
        applySession(res.data.token, res.data.user);
        return res.data.user;
      } finally {
        setAuthLoading(false);
      }
    },
    [applySession]
  );

  const refreshUser = useCallback(async () => {
    if (!token) return null;
    try {
      const res = await api.get('/api/auth/me');
      setUser(res.data.user);
      return res.data.user;
    } catch {
      return null;
    }
  }, [token]);

  const logout = useCallback(() => {
    setAuthToken(null);
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(user && token),
      authLoading,
      login,
      register,
      logout,
      refreshUser,
      setUser,
    }),
    [user, token, authLoading, login, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
