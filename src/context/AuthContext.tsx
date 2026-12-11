import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { apiRequest, setSessionToken } from '../lib/api.ts';
import { auth, logOutFirebase, signInWithGoogle } from '../lib/firebase.ts';
import type { LanguageCode } from '../lib/i18n.ts';
import type { BusinessProfile, MembershipInfo, UserProfile } from '../types/bizsaathi.ts';

interface AuthState {
  user: UserProfile | null;
  business: BusinessProfile | null;
  membership: MembershipInfo | null;
  loading: boolean;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerAccount: (payload: {
    fullName: string;
    email: string;
    phone?: string;
    password: string;
    businessName: string;
    businessCategory: string;
    city?: string;
    includeSampleData: boolean;
  }) => Promise<void>;
  loginWithGooglePopup: () => Promise<void>;
  refreshWorkspace: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [business, setBusiness] = useState<BusinessProfile | null>(null);
  const [membership, setMembership] = useState<MembershipInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [language, setLanguage] = useState<LanguageCode>('en');

  const applyPayload = useCallback(
    (payload: { user: UserProfile; business: BusinessProfile; membership: MembershipInfo }) => {
      setUser(payload.user);
      setBusiness(payload.business);
      setMembership(payload.membership);
      if (payload.user?.preferredLanguage === 'hi') {
        setLanguage('hi');
      } else {
        setLanguage('en');
      }
    },
    [],
  );

  const refreshWorkspace = useCallback(async () => {
    const payload = await apiRequest<{
      user: UserProfile;
      business: BusinessProfile;
      membership: MembershipInfo;
    }>('/api/auth/me');
    applyPayload(payload);
  }, [applyPayload]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      try {
        if (firebaseUser) {
          setSessionToken(null);
          const payload = await apiRequest<{
            user: UserProfile;
            business: BusinessProfile;
            membership: MembershipInfo;
          }>('/api/auth/me');
          applyPayload(payload);
        }
      } catch (err) {
        console.error('Firebase session sync failed:', err);
      } finally {
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, [applyPayload]);

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      const result = await apiRequest<{
        token: string;
        user: UserProfile;
        business: BusinessProfile;
        membership: MembershipInfo;
      }>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
        requireAuth: false,
      });
      setSessionToken(result.token);
      applyPayload(result);
    },
    [applyPayload],
  );

  const registerAccount = useCallback(
    async (payload: {
      fullName: string;
      email: string;
      phone?: string;
      password: string;
      businessName: string;
      businessCategory: string;
      city?: string;
      includeSampleData: boolean;
    }) => {
      const result = await apiRequest<{
        token: string;
        user: UserProfile;
        business: BusinessProfile;
        membership: MembershipInfo;
      }>('/api/auth/register', {
        method: 'POST',
        body: payload,
        requireAuth: false,
      });
      setSessionToken(result.token);
      applyPayload(result);
    },
    [applyPayload],
  );

  const loginWithGooglePopup = useCallback(async () => {
    setSessionToken(null);
    await signInWithGoogle();
    const payload = await apiRequest<{
      user: UserProfile;
      business: BusinessProfile;
      membership: MembershipInfo;
    }>('/api/auth/me');
    applyPayload(payload);
  }, [applyPayload]);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST', requireAuth: true }).catch(() => null);
      if (auth.currentUser) {
        await logOutFirebase();
      }
    } finally {
      setSessionToken(null);
      setUser(null);
      setBusiness(null);
      setMembership(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        business,
        membership,
        loading,
        language,
        setLanguage,
        loginWithEmail,
        registerAccount,
        loginWithGooglePopup,
        refreshWorkspace,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
