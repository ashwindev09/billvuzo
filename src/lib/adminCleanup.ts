import {
  collection,
  doc,
  DocumentReference,
  getDoc,
  getDocs,
  limit,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  isPrimaryAdminEmailAddress,
} from './firebase';
import { logAdminAction } from './adminAudit';
import { AuthUser } from '../types';

const ADMIN_WORKSPACE_SUBCOLLECTIONS = [
  'settings',
  'categories',
  'products',
  'clients',
  'suppliers',
  'sales',
  'purchases',
  'warehouses',
  'branches',
  'staff',
  'payroll',
  'expenses',
] as const;

async function commitDeletesInChunks(refs: DocumentReference[]): Promise<number> {
  let deleted = 0;
  for (let i = 0; i < refs.length; i += 400) {
    const chunk = refs.slice(i, i + 400);
    const batch = writeBatch(db);
    chunk.forEach((ref) => batch.delete(ref));
    await batch.commit();
    deleted += chunk.length;
  }
  return deleted;
}

export async function purgePrimaryAdminAccountData(
  actor: AuthUser
): Promise<{ deletedProfiles: number; deletedWorkspaceDocs: number }> {
  if (!actor.emailVerified || !actor.isPrimaryAdminEmail) {
    return { deletedProfiles: 0, deletedWorkspaceDocs: 0 };
  }

  const sessionKey = `sb_admin_purged_${actor.uid}`;
  if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(sessionKey) === '1') {
    return { deletedProfiles: 0, deletedWorkspaceDocs: 0 };
  }

  const profileRefsMap = new Map<string, DocumentReference>();

  const directProfileRef = doc(db, 'userProfiles', actor.uid);
  try {
    const directSnap = await getDoc(directProfileRef);
    if (directSnap.exists()) {
      profileRefsMap.set(directSnap.ref.path, directSnap.ref);
    }
  } catch {
    // ignore missing or inaccessible direct profile doc
  }

  try {
    const byOwnerSnap = await getDocs(
      query(collection(db, 'userProfiles'), where('ownerId', '==', actor.uid), limit(25))
    );
    byOwnerSnap.docs.forEach((d) => profileRefsMap.set(d.ref.path, d.ref));
  } catch {
    // ignore query fallback errors
  }

  try {
    const byEmailSnap = await getDocs(
      query(collection(db, 'userProfiles'), where('email', '==', BOOTSTRAPPED_ADMIN_EMAIL), limit(25))
    );
    byEmailSnap.docs.forEach((d) => {
      const email = String(d.data()?.email || '');
      if (isPrimaryAdminEmailAddress(email)) {
        profileRefsMap.set(d.ref.path, d.ref);
      }
    });
  } catch {
    // ignore query fallback errors
  }

  const deletedProfiles = await commitDeletesInChunks(Array.from(profileRefsMap.values()));

  let deletedWorkspaceDocs = 0;
  for (const subCol of ADMIN_WORKSPACE_SUBCOLLECTIONS) {
    try {
      while (true) {
        const snap = await getDocs(
          query(
            collection(db, `workspaces/${actor.uid}/${subCol}`),
            where('ownerId', '==', actor.uid),
            limit(200)
          )
        );
        if (snap.empty) break;
        deletedWorkspaceDocs += await commitDeletesInChunks(snap.docs.map((d) => d.ref));
        if (snap.size < 200) break;
      }
    } catch {
      // Continue cleanup across remaining subcollections if one fails
    }
  }

  if (typeof sessionStorage !== 'undefined') {
    try {
      sessionStorage.setItem(sessionKey, '1');
    } catch {
      // ignore storage errors
    }
  }

  if (deletedProfiles > 0 || deletedWorkspaceDocs > 0) {
    await logAdminAction({
      actor,
      action: 'workspace_delete',
      targetType: 'workspace',
      targetId: actor.uid,
      targetLabel: actor.email,
      summary: `Removed admin email user profile (${deletedProfiles}) and store workspace records (${deletedWorkspaceDocs})`,
    });
  }

  return { deletedProfiles, deletedWorkspaceDocs };
}
