import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, tokenStore, setUnauthorizedHandler } from '../services/api';
import { invalidateGeoCache } from '../hooks/useGeoOptions';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(tokenStore.get());
  const [loading, setLoading] = useState(!!tokenStore.get());
  const [sessionMessage, setSessionMessage] = useState('');

  const logout = useCallback((message = '') => {
    tokenStore.clear();
    invalidateGeoCache();
    setToken(null);
    setUser(null);
    setSessionMessage(message);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => logout('Your session has ended. Please sign in again.'));
  }, [logout]);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    api
      .get('/auth/me')
      .then((d) => !cancelled && setUser(d.user))
      .catch(() => !cancelled && logout())
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [token, logout]);

  const login = useCallback(async (email, password) => {
    const d = await api.post('/auth/login', { email, password });
    tokenStore.set(d.token);
    setSessionMessage('');
    setUser(d.user);
    setToken(d.token);
    return d.user;
  }, []);

  const can = useCallback((...perms) => !!user && perms.some((p) => user.permissions.includes(p)), [user]);

  const value = useMemo(() => ({ user, token, loading, login, logout, can, sessionMessage }), [user, token, loading, login, logout, can, sessionMessage]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
