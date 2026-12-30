import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut as firebaseSignOut,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  formatFirebaseAuthError,
  isPrimaryAdminEmailAddress,
} from '../lib/firebase';
import { AuthUser, UserProfile } from '../types';
import {
  buildLegacyUserProfileCleanupPatch,
  clipStr,
  hasLegacyUserProfileFields,
  LIMITS,
} from '../lib/validation';

interface AuthContextValue {
  user: AuthUser | null;
  profile: UserProfile | null;
  authReady: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, fullName: string, businessName: string, phone: string, address: string) => Promise<void>;
  sendResetEmail: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshVerification: () => Promise<boolean>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function getPrimaryEmail(fbUser: FirebaseUser): string {
  return (fbUser.email || fbUser.providerData?.find((p) => p.email)?.email || '').trim();
}

function resolveAdminStatus(fbUser: FirebaseUser): boolean {
  if (!fbUser.emailVerified) return false;
  return isPrimaryAdminEmailAddress(getPrimaryEmail(fbUser));
}

interface PendingSignupDetails {
  displayName: string;
  businessName: string;
  phone: string;
  address: string;
  email: string;
}

function getPendingSignupKey(uid: string): string {
  return `bilvuz_pending_signup_${uid}`;
}

function savePendingSignup(uid: string, data: PendingSignupDetails): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(getPendingSignupKey(uid), JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

function readPendingSignup(uid: string): PendingSignupDetails | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(getPendingSignupKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingSignupDetails>;
    return {
      displayName: clipStr(parsed.displayName || '', LIMITS.displayName),
      businessName: clipStr(parsed.businessName || '', LIMITS.businessName),
      phone: clipStr(parsed.phone || '', LIMITS.phone),
      address: clipStr(parsed.address || '', LIMITS.address),
      email: clipStr(parsed.email || '', LIMITS.email),
    };
  } catch {
    return null;
  }
}

function clearPendingSignup(uid: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(getPendingSignupKey(uid));
  } catch {
    // ignore storage errors
  }
}

async function seedWorkspaceSettingsIfMissing(
  fbUser: FirebaseUser,
  details: { displayName: string; businessName: string; phone: string; address: string }
): Promise<void> {
  const settingsRef = doc(db, `workspaces/${fbUser.uid}/settings`, 'main');
  try {
    const existing = await getDoc(settingsRef);
    if (existing.exists()) return;
    const cleanBiz = clipStr(details.businessName, LIMITS.businessName);
    const cleanName = clipStr(details.displayName, LIMITS.displayName);
    const cleanPhone = clipStr(details.phone, LIMITS.phone);
    const cleanAddress = clipStr(details.address, LIMITS.address);
    await setDoc(settingsRef, {
      ownerId: fbUser.uid,
      businessName: cleanBiz || 'My Business',
      businessType: 'Retail',
      businessEmail: clipStr(fbUser.email || '', LIMITS.email),
      businessPhone: cleanPhone,
      businessAddress: cleanAddress,
      businessTaxId: '',
      userName: cleanName || 'Business Owner',
      userPhone: cleanPhone,
      currency: '₹',
      taxRate: 18,
      invoicePrefix: 'INV',
      invoiceTheme: 'standard',
      enableGst: true,
      enableWarehouse: false,
      enableBranch: false,
      enableSuppliers: true,
      enableInvoicePopup: true,
      setupComplete: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking settings seed
  }
}

async function ensureUserProfile(fbUser: FirebaseUser): Promise<UserProfile | null> {
  if (!fbUser.emailVerified || isPrimaryAdminEmailAddress(getPrimaryEmail(fbUser))) return null;
  const ref = doc(db, 'userProfiles', fbUser.uid);
  const pending = readPendingSignup(fbUser.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const raw = snap.data() as Record<string, unknown>;
      const data = snap.data() as Omit<UserProfile, 'id'>;
      const patch: Record<string, unknown> = {};
      if (hasLegacyUserProfileFields(raw)) {
        Object.assign(patch, buildLegacyUserProfileCleanupPatch(() => deleteField()));
      }
      if (data.role === 'admin') {
        data.role = 'user';
      }
      if (pending) {
        if (!data.displayName && pending.displayName) {
          data.displayName = pending.displayName;
          patch.displayName = pending.displayName;
        }
        if (!data.businessName && pending.businessName) {
          data.businessName = pending.businessName;
          patch.businessName = pending.businessName;
        }
        if (!data.phone && pending.phone) {
          data.phone = pending.phone;
          patch.phone = pending.phone;
        }
        if (!data.address && pending.address) {
          data.address = pending.address;
          patch.address = pending.address;
        }
        await seedWorkspaceSettingsIfMissing(fbUser, pending);
        clearPendingSignup(fbUser.uid);
      }
      const loginKey = `sb_last_login_${fbUser.uid}`;
      const alreadyUpdated =
        typeof sessionStorage !== 'undefined' && sessionStorage.getItem(loginKey) === '1';
      if (!alreadyUpdated) {
        if (typeof sessionStorage !== 'undefined') {
          try {
            sessionStorage.setItem(loginKey, '1');
          } catch {
            // ignore storage errors
          }
        }
        patch.lastLoginAt = serverTimestamp();
      }
      if (Object.keys(patch).length > 0) {
        patch.updatedAt = serverTimestamp();
        await updateDoc(ref, patch).catch(() => {});
      }
      return { id: snap.id, ...data };
    }
    const cleanName = clipStr(
      pending?.displayName || fbUser.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'Business Owner'),
      LIMITS.displayName
    );
    const cleanBiz = clipStr(pending?.businessName || '', LIMITS.businessName);
    const cleanPhone = clipStr(pending?.phone || '', LIMITS.phone);
    const cleanAddress = clipStr(pending?.address || '', LIMITS.address);
    const newProfile: Record<string, unknown> = {
      ownerId: fbUser.uid,
      email: clipStr(fbUser.email || pending?.email || 'user@billvuz.app', LIMITS.email),
      displayName: cleanName || 'Business Owner',
      role: 'user' as const,
      isSuspended: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
    };
    if (cleanBiz) newProfile.businessName = cleanBiz;
    if (cleanPhone) newProfile.phone = cleanPhone;
    if (cleanAddress) newProfile.address = cleanAddress;
    await setDoc(ref, newProfile);
    if (pending) {
      await seedWorkspaceSettingsIfMissing(fbUser, {
        displayName: cleanName,
        businessName: cleanBiz,
        phone: cleanPhone,
        address: cleanAddress,
      });
      clearPendingSignup(fbUser.uid);
    }
    return {
      id: fbUser.uid,
      ownerId: fbUser.uid,
      email: newProfile.email as string,
      displayName: newProfile.displayName as string,
      businessName: cleanBiz || undefined,
      phone: cleanPhone || undefined,
      address: cleanAddress || undefined,
      role: 'user',
      isSuspended: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (err) {
    console.warn('Could not sync user profile:', err);
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const hydrateUser = useCallback(async (fbUser: FirebaseUser | null) => {
    if (!fbUser) {
      setUser(null);
      setProfile(null);
      setAuthReady(true);
      return;
    }

    const primaryEmail = getPrimaryEmail(fbUser);
    const isPrimaryAdminEmail = fbUser.emailVerified && isPrimaryAdminEmailAddress(primaryEmail);
    const isAdminInitial = isPrimaryAdminEmail;

    const hydrated: AuthUser = {
      uid: fbUser.uid,
      email: primaryEmail,
      displayName: fbUser.displayName || primaryEmail.split('@')[0] || 'User',
      emailVerified: fbUser.emailVerified,
      photoURL: fbUser.photoURL || undefined,
      isAdmin: isAdminInitial,
      isPrimaryAdminEmail,
    };
    setUser(hydrated);
    setAuthReady(true);

    if (fbUser.emailVerified && !isPrimaryAdminEmail) {
      void ensureUserProfile(fbUser).then((prof) => {
        if (auth.currentUser?.uid !== fbUser.uid) return;
        setProfile(prof);
      });
    } else {
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      void hydrateUser(fbUser);
    });
    return unsubscribe;
  }, [hydrateUser]);

  useEffect(() => {
    if (!user?.uid || !user.emailVerified || user.isPrimaryAdminEmail) {
      return;
    }
    const uid = user.uid;
    const unsub = onSnapshot(
      doc(db, 'userProfiles', uid),
      (snap) => {
        if (snap.exists() && auth.currentUser?.uid === uid) {
          const data = snap.data() as Omit<UserProfile, 'id'>;
          setProfile({
            id: snap.id,
            ...data,
            role: data.role === 'admin' ? 'user' : data.role,
          });
        }
      },
      () => {
        // Non-blocking listener; ensureUserProfile handles initial hydration
      }
    );
    return () => unsub();
  }, [user?.uid, user?.emailVerified, user?.isPrimaryAdminEmail]);

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }
  }, []);

  const signUpWithEmail = useCallback(
    async (
      email: string,
      password: string,
      fullName: string,
      businessName: string,
      phone: string,
      address: string
    ) => {
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const cleanName = clipStr(fullName, LIMITS.displayName);
        const cleanBiz = clipStr(businessName, LIMITS.businessName);
        const cleanPhone = clipStr(phone, LIMITS.phone);
        const cleanAddress = clipStr(address, LIMITS.address);

        if (cleanName) {
          await updateProfile(cred.user, { displayName: cleanName });
        }

        const pendingDetails: PendingSignupDetails = {
          displayName: cleanName || 'Business Owner',
          businessName: cleanBiz || 'My Business',
          phone: cleanPhone,
          address: cleanAddress,
          email: clipStr(cred.user.email || email.trim(), LIMITS.email),
        };
        savePendingSignup(cred.user.uid, pendingDetails);

        // Firestore rules require verified emails before writing profile/settings docs.
        if (cred.user.emailVerified) {
          await ensureUserProfile(cred.user);
        } else {
          await sendEmailVerification(cred.user);
        }

        await hydrateUser(cred.user);
      } catch (err) {
        throw new Error(formatFirebaseAuthError(err));
      }
    },
    [hydrateUser]
  );

  const sendResetEmail = useCallback(async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }
  }, []);

  const resendVerification = useCallback(async () => {
    if (!auth.currentUser) throw new Error('No signed-in user found.');
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (err) {
      throw new Error(formatFirebaseAuthError(err));
    }
  }, []);

  const refreshVerification = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    await hydrateUser(auth.currentUser);
    return auth.currentUser.emailVerified;
  }, [hydrateUser]);

  const signOut = useCallback(async () => {
    const uid = auth.currentUser?.uid || user?.uid;
    if (uid) clearPendingSignup(uid);
    await firebaseSignOut(auth);
    setUser(null);
    setProfile(null);
  }, [user?.uid]);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendResetEmail,
        resendVerification,
        refreshVerification,
        signOut,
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
