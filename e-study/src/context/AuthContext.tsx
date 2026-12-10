import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { AiConfig, StudyLanguage, UserProfile, UserRole } from '../types/estudy';

const BOOTSTRAP_ADMIN_EMAIL = 'zerihuna182@gmail.com';

const DEFAULT_AI_CONFIG: AiConfig = {
  activeModel: 'gemini-4-hydrogen',
  thinkingLevel: 'LOW',
  dailyRequestsPerUser: 50,
  enableTutor: true,
  enableQuestionGenerator: true,
  enableStudyPlanner: true,
  updatedBy: 'system',
};

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfile | null;
  aiConfig: AiConfig;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  signInWithGoogle: () => Promise<void>;
  registerWithEmail: (params: {
    email: string;
    password: string;
    displayName: string;
    gradeLevel: number;
    preferredLanguage: StudyLanguage;
  }) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateMyProfile: (updates: Partial<Pick<UserProfile, 'displayName' | 'gradeLevel' | 'preferredLanguage' | 'schoolName' | 'stream'>>) => Promise<void>;
  logout: () => Promise<void>;
  effectiveRole: UserRole;
  previewRole: UserRole | null;
  setPreviewRole: (role: UserRole | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [aiConfig, setAiConfig] = useState<AiConfig>(DEFAULT_AI_CONFIG);
  const [previewRole, setPreviewRole] = useState<UserRole | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('estudy_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('estudy_theme', theme);
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  const loadAiConfig = async () => {
    try {
      const snap = await getDoc(doc(db, 'aiConfig', 'default'));
      if (snap.exists()) {
        setAiConfig(snap.data() as AiConfig);
      }
    } catch {
      // Use default AI config if not yet seeded by admin
    }
  };

  const syncProfile = async (user: User) => {
    const userPath = `users/${user.uid}`;
    try {
      const userRef = doc(db, 'users', user.uid);
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        setProfile(snap.data() as UserProfile);
      } else if (user.emailVerified) {
        const isBootstrapAdmin = user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
        const initialProfile: UserProfile = {
          uid: user.uid,
          email: user.email || 'student@estudy.et',
          displayName: user.displayName || (user.email ? user.email.split('@')[0] : 'E-STUDY Learner'),
          role: isBootstrapAdmin ? 'admin' : 'student',
          gradeLevel: 10,
          preferredLanguage: 'en',
          schoolName: 'Ethiopia Secondary School',
          stream: 'general',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(userRef, initialProfile);
        if (isBootstrapAdmin) {
          await setDoc(doc(db, 'admins', user.uid), {
            uid: user.uid,
            email: initialProfile.email,
            grantedBy: 'bootstrap',
            createdAt: serverTimestamp(),
          });
        }
        setProfile(initialProfile);
      } else {
        setProfile(null);
      }
      await loadAiConfig();
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, userPath);
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await syncProfile(user);
      } else {
        setProfile(null);
        setPreviewRole(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const registerWithEmail = async (params: {
    email: string;
    password: string;
    displayName: string;
    gradeLevel: number;
    preferredLanguage: StudyLanguage;
  }) => {
    const cred = await createUserWithEmailAndPassword(auth, params.email, params.password);
    await updateProfile(cred.user, { displayName: params.displayName });
    await sendEmailVerification(cred.user);
    localStorage.setItem(
      `estudy_pending_profile_${cred.user.uid}`,
      JSON.stringify({
        displayName: params.displayName,
        gradeLevel: params.gradeLevel,
        preferredLanguage: params.preferredLanguage,
      }),
    );
  };

  const signInWithEmail = async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    await cred.user.reload();
    if (cred.user.emailVerified) {
      const pendingRaw = localStorage.getItem(`estudy_pending_profile_${cred.user.uid}`);
      const userRef = doc(db, 'users', cred.user.uid);
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        const pending = pendingRaw ? JSON.parse(pendingRaw) : {};
        const isBootstrapAdmin = cred.user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL;
        const newProfile: UserProfile = {
          uid: cred.user.uid,
          email: cred.user.email || email,
          displayName: pending.displayName || cred.user.displayName || email.split('@')[0],
          role: isBootstrapAdmin ? 'admin' : 'student',
          gradeLevel: Number(pending.gradeLevel || 10),
          preferredLanguage: pending.preferredLanguage || 'en',
          stream: 'general',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(userRef, newProfile);
        localStorage.removeItem(`estudy_pending_profile_${cred.user.uid}`);
      }
      await syncProfile(cred.user);
    }
  };

  const sendPasswordReset = async (email: string) => {
    await sendPasswordResetEmail(auth, email);
  };

  const resendVerification = async () => {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  };

  const refreshProfile = async () => {
    if (auth.currentUser) {
      await auth.currentUser.reload();
      setFirebaseUser({ ...auth.currentUser } as User);
      await syncProfile(auth.currentUser);
    }
  };

  const updateMyProfile = async (
    updates: Partial<Pick<UserProfile, 'displayName' | 'gradeLevel' | 'preferredLanguage' | 'schoolName' | 'stream'>>,
  ) => {
    if (!firebaseUser) return;
    const path = `users/${firebaseUser.uid}`;
    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
      setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const logout = async () => {
    await signOut(auth);
  };

  const actualRole: UserRole = profile?.role || 'student';
  const effectiveRole: UserRole = actualRole === 'admin' && previewRole ? previewRole : actualRole;

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        profile,
        aiConfig,
        theme,
        toggleTheme,
        signInWithGoogle,
        registerWithEmail,
        signInWithEmail,
        sendPasswordReset,
        resendVerification,
        refreshProfile,
        updateMyProfile,
        logout,
        effectiveRole,
        previewRole,
        setPreviewRole,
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
