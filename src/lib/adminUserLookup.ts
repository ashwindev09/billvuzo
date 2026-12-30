import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  where,
} from 'firebase/firestore';
import { db, isPrimaryAdminEmailAddress } from './firebase';
import { normalizePhoneDigits } from './adminUserSearch';
import { isValidDocId } from './validation';
import { UserProfile } from '../types';

/**
 * Bounded Firestore exact lookup for users outside the initial 200-profile snapshot.
 * Triggered explicitly by the admin (never per keystroke).
 */
export async function findUserProfilesInDatabase(rawQuery: string): Promise<UserProfile[]> {
  const trimmed = rawQuery.trim();
  if (trimmed.length < 3) return [];

  const tasks: Promise<UserProfile[]>[] = [];

  // Direct document ID / UID lookup
  if (isValidDocId(trimmed)) {
    tasks.push(
      getDoc(doc(db, 'userProfiles', trimmed))
        .then((snap) => {
          if (!snap.exists()) return [];
          const data = snap.data() as Omit<UserProfile, 'id'>;
          return [{ id: snap.id, ...data }];
        })
        .catch(() => [])
    );
  }

  // Exact email lookup (lowercase + original casing if different)
  if (trimmed.includes('@')) {
    const emailCandidates = Array.from(new Set([trimmed.toLowerCase(), trimmed]));
    emailCandidates.forEach((emailCandidate) => {
      tasks.push(
        getDocs(
          query(
            collection(db, 'userProfiles'),
            where('email', '==', emailCandidate),
            limit(10)
          )
        )
          .then((snap) =>
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserProfile, 'id'>) }))
          )
          .catch(() => [])
      );
    });
  }

  // Exact phone string lookup (both trimmed input and +91 variants for 10-digit numbers)
  const digits = normalizePhoneDigits(trimmed);
  if (digits.length >= 7 && !trimmed.includes('@')) {
    const phoneCandidates = new Set<string>([trimmed]);
    if (digits.length === 10) {
      phoneCandidates.add(digits);
      phoneCandidates.add(`+91 ${digits}`);
      phoneCandidates.add(`+91${digits}`);
    }
    phoneCandidates.forEach((phoneCandidate) => {
      tasks.push(
        getDocs(
          query(
            collection(db, 'userProfiles'),
            where('phone', '==', phoneCandidate),
            limit(10)
          )
        )
          .then((snap) =>
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserProfile, 'id'>) }))
          )
          .catch(() => [])
      );
    });
  }

  if (tasks.length === 0) return [];

  const batches = await Promise.all(tasks);
  const byId = new Map<string, UserProfile>();
  batches.flat().forEach((u) => {
    if (!isPrimaryAdminEmailAddress(u.email)) {
      byId.set(u.id, u);
    }
  });
  return Array.from(byId.values());
}
