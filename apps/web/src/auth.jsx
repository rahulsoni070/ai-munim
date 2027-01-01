// Shares "who is logged in" with every page.
import { createContext, useContext, useEffect, useState } from 'react';
import { post, refreshSession, setAccessToken, setOnSessionEnd } from './api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  // undefined = still checking, null = logged out, object = logged in
  const [session, setSession] = useState(undefined);

  useEffect(() => {
    setOnSessionEnd(() => setSession(null));
    refreshSession().then(setSession).catch(() => setSession(null));
  }, []);

  async function enter(path, form) {
    const data = await post(path, form);
    setAccessToken(data.accessToken);
    setSession(data.session);
  }

  async function logout() {
    await post('/auth/logout').catch(() => {});
    setAccessToken(null);
    setSession(null);
  }

  const value = {
    session,
    isOwner: session?.role === 'owner',
    login: (form) => enter('/auth/login', form),
    signup: (form) => enter('/auth/signup', form),
    logout,
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
