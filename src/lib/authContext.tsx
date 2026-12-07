import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, setAccessToken } from './api';
import { AuthUser } from '../types/vexra';

export interface VerificationDeliveryStatus {
  emailSent: boolean;
  smtpConfigured: boolean;
  message: string;
  error?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  verificationDelivery: VerificationDeliveryStatus | null;
  setVerificationDelivery: React.Dispatch<React.SetStateAction<VerificationDeliveryStatus | null>>;
  login: (identifier: string, password: string) => Promise<AuthUser>;
  register: (
    username: string,
    email: string,
    password: string,
    referralCode?: string
  ) => Promise<{ user: AuthUser; emailSent: boolean; smtpConfigured: boolean; emailError?: string; message?: string }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUserDirect: React.Dispatch<React.SetStateAction<AuthUser | null>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [verificationDelivery, setVerificationDelivery] = useState<VerificationDeliveryStatus | null>(null);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiRequest<{ user: AuthUser; token?: string }>('/api/auth/me');
      if (res.token) setAccessToken(res.token);
      setUser(res.user);
      if (res.user.emailVerified) {
        setVerificationDelivery(null);
      }
    } catch {
      setUser(null);
      setAccessToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (identifier: string, password: string) => {
    const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    setAccessToken(res.token);
    setUser(res.user);
    setVerificationDelivery(null);
    return res.user;
  }, []);

  const register = useCallback(async (username: string, email: string, password: string, referralCode = '') => {
    const res = await apiRequest<{
      token: string;
      user: AuthUser;
      emailSent: boolean;
      smtpConfigured: boolean;
      emailError?: string;
      message?: string;
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, email, password, referralCode }),
    });
    setAccessToken(res.token);
    setUser(res.user);
    setVerificationDelivery({
      emailSent: Boolean(res.emailSent),
      smtpConfigured: Boolean(res.smtpConfigured),
      message:
        res.message ||
        (res.emailSent
          ? `Verification email sent to ${res.user.email} from noreply@vexra.wtf.`
          : res.emailError || 'Verification email could not be delivered.'),
      error: res.emailError,
    });
    return {
      user: res.user,
      emailSent: res.emailSent,
      smtpConfigured: res.smtpConfigured,
      emailError: res.emailError,
      message: res.message,
    };
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    } finally {
      setAccessToken(null);
      setUser(null);
      setVerificationDelivery(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        verificationDelivery,
        setVerificationDelivery,
        login,
        register,
        logout,
        refreshUser,
        setUserDirect: setUser,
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
