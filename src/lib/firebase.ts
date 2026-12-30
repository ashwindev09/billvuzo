import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  memoryLocalCache,
  doc,
  getDocFromServer,
  Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { OperationType } from '../types';
import { PRIMARY_ADMIN_EMAIL, isPrimaryAdminEmailAddress } from './validation';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

function createFirestoreDb(): Firestore {
  const databaseId = firebaseConfig.firestoreDatabaseId;
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
        experimentalAutoDetectLongPolling: true,
        ignoreUndefinedProperties: true,
      },
      databaseId
    );
  } catch {
    try {
      return initializeFirestore(
        app,
        {
          localCache: memoryLocalCache(),
          experimentalAutoDetectLongPolling: true,
          ignoreUndefinedProperties: true,
        },
        databaseId
      );
    } catch {
      return getFirestore(app, databaseId);
    }
  }
}

export function isRateLimitError(error: unknown): boolean {
  if (!error) return false;
  const obj = error as { code?: string; message?: string };
  const code = String(obj.code || '').toLowerCase();
  const msg = error instanceof Error ? error.message : String(obj.message || error);
  return (
    code === 'resource-exhausted' ||
    code === 'auth/too-many-requests' ||
    /rate\s*exceeded|quota\s*exceeded|too\s*many\s*requests|resource[- ]exhausted|\b429\b/i.test(msg)
  );
}

export function isConnectivityError(error: unknown): boolean {
  if (!error) return false;
  const obj = error as { code?: string; message?: string };
  const code = String(obj.code || '').toLowerCase();
  const msg = error instanceof Error ? error.message : String(obj.message || error);
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'auth/network-request-failed' ||
    /client is offline|failed to get document because the client is offline|could not reach cloud firestore|didn'?t respond within \d+ seconds|deadline[- ]exceeded|network[- ]request[- ]failed|\bunavailable\b/i.test(
      msg
    )
  );
}

export const db = createFirestoreDb();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const BOOTSTRAPPED_ADMIN_EMAIL = PRIMARY_ADMIN_EMAIL;
export { isPrimaryAdminEmailAddress };

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
}

export function logFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreErrorInfo {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  const isProd =
    typeof import.meta !== 'undefined' &&
    Boolean((import.meta as { env?: { PROD?: boolean } }).env?.PROD);
  if (isProd) {
    console.error(
      'Firestore Error:',
      JSON.stringify({
        error: errInfo.error,
        operationType: errInfo.operationType,
        path: errInfo.path,
        authInfo: {
          userId: errInfo.authInfo.userId,
          emailVerified: errInfo.authInfo.emailVerified,
          isAnonymous: errInfo.authInfo.isAnonymous,
        },
      })
    );
  } else {
    console.error('Firestore Error:', JSON.stringify(errInfo));
  }
  return errInfo;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo = logFirestoreError(error, operationType, path);
  throw new Error(JSON.stringify(errInfo));
}

export function formatFirebaseAuthError(error: unknown): string {
  const raw = error as { code?: string; message?: string };
  const code = raw?.code || '';
  const message = raw?.message || 'Authentication failed. Please try again.';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact your administrator for help.';
    case 'auth/email-already-in-use':
    case 'auth/account-exists-with-different-credential':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/missing-email':
      return 'Please enter your email address.';
    case 'auth/missing-password':
      return 'Please enter your password.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing.';
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Please allow popups for this site.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in Firebase Console. Enable it under Authentication → Sign-in method, or use Google Sign-In.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your internet connection.';
    default:
      if (message.includes('Firebase:') || message.includes('auth/')) {
        return 'Authentication failed. Please check your details and try again.';
      }
      return message;
  }
}

function mapFirestoreErrorText(msg: string, fallback: string, code = ''): string {
  const lowerCode = code.toLowerCase();
  if (lowerCode === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
    return 'Permission denied. Please verify your email and try again.';
  }
  if (lowerCode === 'not-found' || /no document to update|\bnot-found\b/i.test(msg)) {
    return 'This record no longer exists or was removed. Refresh and try again.';
  }
  if (
    lowerCode === 'aborted' ||
    lowerCode === 'failed-precondition' ||
    /failed-precondition|aborted|concurrent/i.test(msg)
  ) {
    return 'Could not save right now due to a concurrent update. Please try again.';
  }
  if (/rate\s*exceeded|quota\s*exceeded|too\s*many\s*requests|resource[- ]exhausted|\b429\b/i.test(msg)) {
    return 'Too many requests right now. Please wait a few seconds and try again.';
  }
  if (
    lowerCode === 'unavailable' ||
    lowerCode === 'deadline-exceeded' ||
    /could not reach cloud firestore|didn'?t respond within \d+ seconds|deadline[- ]exceeded|\bunavailable\b/i.test(
      msg
    )
  ) {
    return 'Sync connection timed out. Please check your internet connection and retry.';
  }
  if (/client is offline|network/i.test(msg)) {
    return 'You appear to be offline. Changes will sync once reconnected.';
  }
  if (msg.includes('Firebase:') || msg.includes('firestore/')) {
    return fallback;
  }
  return msg;
}

export function getUserFriendlyError(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const code = String((error as { code?: string })?.code || '');
  if (!raw) return fallback;
  if (isRateLimitError(error)) {
    return 'Too many requests right now. Please wait a few seconds and try again.';
  }
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (parsed?.error) {
      return mapFirestoreErrorText(String(parsed.error), fallback, code);
    }
  } catch {
    // plain message
  }
  return mapFirestoreErrorText(raw, fallback, code);
}

export async function testConnection(): Promise<{ connected: boolean; message: string }> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    const targetRef = !auth.currentUser
      ? doc(db, 'test', 'connection')
      : doc(db, 'workspaces', auth.currentUser.uid, 'settings', 'main');
    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error("Cloud Firestore didn't respond within 10 seconds."));
      }, 10000);
    });
    await Promise.race([getDocFromServer(targetRef), timeoutPromise]);
    return { connected: true, message: 'Connected to Cloud Firestore.' };
  } catch (error) {
    if (isConnectivityError(error)) {
      return { connected: false, message: 'Unable to reach Cloud Firestore. Check your connection and retry.' };
    }
    // A permission-denied or missing-doc server response confirms Firestore responded cleanly
    return { connected: true, message: 'Firestore reachable.' };
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}
