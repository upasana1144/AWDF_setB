import { createContext, useContext, useState, useCallback } from 'react';

const AuthContext = createContext(null);

const STORAGE_KEY = 'medislot_auth';

function isTokenExpired(token) {
  if (!token || typeof token !== 'string') return true;
  const parts = token.split('.');
  if (parts.length !== 3) return true;

  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(atob(padded));
    if (typeof payload.exp !== 'number') return true;
    return payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

function getInitialAuthState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { user: null, token: null, role: null, expiredOnStart: false };
    const parsed = JSON.parse(raw);

    if (!parsed.token || isTokenExpired(parsed.token)) {
      localStorage.removeItem(STORAGE_KEY);
      return {
        user: null,
        token: null,
        role: null,
        expiredOnStart: Boolean(parsed.token),
      };
    }

    return {
      user: parsed.user || null,
      token: parsed.token,
      role: parsed.user?.role || parsed.role || null,
      expiredOnStart: false,
    };
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return { user: null, token: null, role: null, expiredOnStart: false };
  }
}

export function AuthProvider({ children }) {
  const [initialState] = useState(getInitialAuthState);
  const [auth, setAuth] = useState({
    user: initialState.user,
    token: initialState.token,
    role: initialState.role,
  });
  const [sessionMessage, setSessionMessage] = useState(
    initialState.expiredOnStart ? 'Your session expired. Please sign in again.' : ''
  );

  const login = useCallback((userData, token) => {
    const nextState = {
      user: userData,
      token,
      role: userData?.role || null,
    };
    setAuth(nextState);
    setSessionMessage('');
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
  }, []);

  const logout = useCallback((reason) => {
    setAuth({ user: null, token: null, role: null });
    localStorage.removeItem(STORAGE_KEY);
    if (reason === 'expired') {
      setSessionMessage('Your session expired. Please sign in again.');
    } else {
      setSessionMessage('');
    }
  }, []);

  const clearSessionMessage = useCallback(() => {
    setSessionMessage('');
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user: auth.user,
        token: auth.token,
        role: auth.role,
        sessionMessage,
        clearSessionMessage,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
