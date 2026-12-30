import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from '../lib/firebase';
import type { UserProfile, UserRole } from '../types/promsa';

const BOOTSTRAP_ADMIN_EMAIL = 'cursodevidaadulto@gmail.com';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  role: UserRole;
  isAdmin: boolean;
  authReady: boolean;
  dbConnected: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [dbConnected, setDbConnected] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    void testConnection().then((ok) => setDbConnected(ok));

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthError(null);

      if (!firebaseUser) {
        setProfile(null);
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }

      try {
        const emailLower = (firebaseUser.email || '').toLowerCase();
        const isBootstrap =
          emailLower === BOOTSTRAP_ADMIN_EMAIL && firebaseUser.emailVerified;

        // Check admins collection
        let hasAdminDoc = false;
        try {
          const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
          hasAdminDoc = adminSnap.exists();
        } catch {
          hasAdminDoc = false;
        }

        const effectiveAdmin = isBootstrap || hasAdminDoc;
        setIsAdmin(effectiveAdmin);

        // Load or create profile document
        const userRef = doc(db, 'users', firebaseUser.uid);
        let userSnap;
        try {
          userSnap = await getDoc(userRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `users/${firebaseUser.uid}`);
        }

        const nowIso = new Date().toISOString();
        if (userSnap && userSnap.exists()) {
          const existing = userSnap.data() as UserProfile;
          setProfile({
            ...existing,
            role: effectiveAdmin ? 'admin' : existing.role,
          });
        } else {
          const newProfile: UserProfile = {
            uid: firebaseUser.uid,
            email: firebaseUser.email || '',
            displayName: (firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Usuario').slice(0, 120),
            role: effectiveAdmin ? 'admin' : 'consulta',
            active: true,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          if (firebaseUser.photoURL) {
            newProfile.photoURL = firebaseUser.photoURL.slice(0, 500);
          }
          try {
            await setDoc(userRef, newProfile);
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, `users/${firebaseUser.uid}`);
          }
          setProfile(newProfile);
        }
      } catch (err) {
        console.error('Error synchronizing auth profile:', err);
        setAuthError('No se pudo verificar el perfil en la base de datos.');
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al iniciar sesión.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('No se pudo iniciar sesión con Google. Intente nuevamente.');
      }
    }
  };

  const logout = async () => {
    setAuthError(null);
    await signOut(auth);
  };

  const getIdToken = async () => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken();
  };

  const role: UserRole = isAdmin ? 'admin' : profile?.role || 'consulta';

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        role,
        isAdmin,
        authReady,
        dbConnected,
        authError,
        signInWithGoogle,
        logout,
        getIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe utilizarse dentro de AuthProvider');
  return ctx;
}
