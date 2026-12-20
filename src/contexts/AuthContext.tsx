import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { auth, authFetch, logOut, signInWithGoogle } from '../lib/firebase';
import type { Department, UserProfile } from '../types';

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  profile: UserProfile | null;
  departments: Department[];
  loading: boolean;
  authError: string | null;
  signIn: () => Promise<boolean>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshDepartments: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const refreshDepartments = useCallback(async () => {
    try {
      const res = await authFetch('/api/departments');
      if (!res.ok) return;
      const data = await res.json();
      setDepartments(data.departments ?? []);
    } catch {
      // handled silently when signed out
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const res = await authFetch('/api/me');
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Could not load your account profile.');
      }
      const data = await res.json();
      setProfile(data.user ?? null);
      setAuthError(null);
      await refreshDepartments();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to sync account.';
      setAuthError(message);
    }
  }, [refreshDepartments]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (fbUser) {
        setLoading(true);
        await refreshProfile();
        setLoading(false);
      } else {
        setProfile(null);
        setDepartments([]);
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, [refreshProfile]);

  const signIn = useCallback(async (): Promise<boolean> => {
    setAuthError(null);
    try {
      await signInWithGoogle();
      return true;
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Sign-in popup was closed before completing.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Your browser blocked the sign-in window. Please allow popups and retry.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Sign-in failed. Please try again.');
      }
      return false;
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    await logOut();
    setProfile(null);
    setFirebaseUser(null);
    setDepartments([]);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        departments,
        loading,
        authError,
        signIn,
        signOut: handleSignOut,
        refreshProfile,
        refreshDepartments,
        clearError: () => setAuthError(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
