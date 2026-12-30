import { isPrimaryAdminEmailAddress } from './validation';
import { UserProfile } from '../types';

export function normalizePhoneDigits(value: string | undefined | null): string {
  return String(value || '').replace(/\D+/g, '');
}

export function buildUserSearchTokens(rawQuery: string): string[] {
  return rawQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Multi-token match across UID, display name, email, business name, phone (including digits-only), and address.
 */
export function matchesAdminUserQuery(user: UserProfile, rawQuery: string): boolean {
  const tokens = buildUserSearchTokens(rawQuery);
  if (tokens.length === 0) return true;

  const haystackParts = [
    user.id,
    user.displayName,
    user.email,
    user.businessName || '',
    user.phone || '',
    user.address || '',
  ]
    .join(' ')
    .toLowerCase();

  const phoneDigits = normalizePhoneDigits(user.phone);

  return tokens.every((token) => {
    if (haystackParts.includes(token)) return true;
    const tokenDigits = normalizePhoneDigits(token);
    if (tokenDigits.length >= 4 && phoneDigits.includes(tokenDigits)) return true;
    return false;
  });
}

function scoreAdminUserMatch(user: UserProfile, rawQuery: string): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 0;

  const idLower = (user.id || '').toLowerCase();
  const emailLower = (user.email || '').toLowerCase();
  const nameLower = (user.displayName || '').toLowerCase();
  const bizLower = (user.businessName || '').toLowerCase();
  const phoneDigits = normalizePhoneDigits(user.phone);
  const queryDigits = normalizePhoneDigits(q);

  if (idLower === q || emailLower === q) return 1000;
  if (queryDigits.length >= 7 && phoneDigits === queryDigits) return 950;
  if (emailLower.startsWith(q) || nameLower.startsWith(q)) return 800;
  if (bizLower.startsWith(q) || idLower.startsWith(q)) return 700;
  if (nameLower.includes(q) || emailLower.includes(q)) return 500;
  return 200;
}

export function filterAndRankAdminUsers(
  users: UserProfile[],
  rawQuery: string,
  maxResults?: number
): UserProfile[] {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return typeof maxResults === 'number' ? users.slice(0, maxResults) : [...users];
  }

  const matched = users
    .filter((u) => matchesAdminUserQuery(u, trimmed))
    .sort((a, b) => {
      const scoreDiff = scoreAdminUserMatch(b, trimmed) - scoreAdminUserMatch(a, trimmed);
      if (scoreDiff !== 0) return scoreDiff;
      return (a.displayName || '').localeCompare(b.displayName || '');
    });

  return typeof maxResults === 'number' ? matched.slice(0, maxResults) : matched;
}

export function mergeUniqueAdminUsers(
  primary: UserProfile[],
  extra: UserProfile[]
): UserProfile[] {
  if (extra.length === 0) return primary;
  const seen = new Set(primary.map((u) => u.id));
  const merged = [...primary];
  extra.forEach((u) => {
    if (!seen.has(u.id) && !isPrimaryAdminEmailAddress(u.email)) {
      seen.add(u.id);
      merged.push(u);
    }
  });
  return merged;
}
