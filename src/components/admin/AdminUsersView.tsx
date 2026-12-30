import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Search,
  Pencil,
  Trash2,
  FolderSearch,
  Download,
  ArrowUpDown,
  RotateCcw,
  Plus,
  Columns3,
  PauseCircle,
  PlayCircle,
  X,
  Database,
  Loader2,
} from 'lucide-react';
import { format } from 'date-fns';
import { db, getUserFriendlyError, isPrimaryAdminEmailAddress } from '../../lib/firebase';
import { logAdminAction } from '../../lib/adminAudit';
import { matchesAdminUserQuery } from '../../lib/adminUserSearch';
import { findUserProfilesInDatabase } from '../../lib/adminUserLookup';
import { parseFirestoreDate } from '../../utils/date';
import {
  buildLegacyUserProfileCleanupPatch,
  clipStr,
  exportRowsToCsv,
  formatCurrency,
  generateDocId,
  LIMITS,
  PRIMARY_ADMIN_EMAIL,
} from '../../lib/validation';
import { clampPageNumber } from '../../lib/auditHelpers';
import { AuthUser, UserProfile, UserRole } from '../../types';
import {
  ConfirmDialog,
  Modal,
  Pagination,
  StatusText,
  TableSkeleton,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
  selectClass,
} from '../ui/WorkspaceUI';

type SortKey = 'displayName' | 'email' | 'role' | 'totalProfit' | 'createdAt' | 'lastLoginAt';

function formatTs(val: unknown): string {
  const d = parseFirestoreDate(val);
  return d.getTime() > 0 ? format(d, 'dd MMM yyyy') : '—';
}

interface AdminUsersViewProps {
  mode: 'directory' | 'grid';
  actor: AuthUser;
  users: UserProfile[];
  loading: boolean;
  searchQuery?: string;
  onSearchQueryChange?: (q: string) => void;
  onUsersDiscovered?: (found: UserProfile[]) => void;
  createOpen: boolean;
  onCreateOpenChange: (open: boolean) => void;
  onInspectUser: (userId: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function AdminUsersView({
  mode,
  actor,
  users,
  loading,
  searchQuery,
  onSearchQueryChange,
  onUsersDiscovered,
  createOpen,
  onCreateOpenChange,
  onInspectUser,
  onNotify,
}: AdminUsersViewProps) {
  const [localSearch, setLocalSearch] = useState('');
  const search = searchQuery !== undefined ? searchQuery : localSearch;
  const setSearch = (value: string) => {
    if (onSearchQueryChange) onSearchQueryChange(value);
    else setLocalSearch(value);
  };
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [dbSearching, setDbSearching] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const bulkBusyRef = useRef(false);

  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [deletingUser, setDeletingUser] = useState<UserProfile | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const [colMenuOpen, setColMenuOpen] = useState(false);
  const colMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!colMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (colMenuRef.current && !colMenuRef.current.contains(e.target as Node)) {
        setColMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setColMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [colMenuOpen]);
  const [showCols, setShowCols] = useState({
    business: true,
    phone: true,
    address: true,
    profit: true,
    role: true,
    status: true,
    joined: true,
    lastLogin: mode === 'grid',
  });

  const [newForm, setNewForm] = useState({
    displayName: '',
    email: '',
    businessName: '',
    phone: '',
    address: '',
  });

  const pageSize = mode === 'grid' ? 20 : 12;

  const filtered = useMemo(() => {
    const q = search.trim();
    const list = users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (statusFilter === 'active' && u.isSuspended) return false;
      if (statusFilter === 'suspended' && !u.isSuspended) return false;
      if (!q) return true;
      return matchesAdminUserQuery(u, q);
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'createdAt' || sortKey === 'lastLoginAt') {
        cmp = parseFirestoreDate(a[sortKey]).getTime() - parseFirestoreDate(b[sortKey]).getTime();
      } else if (sortKey === 'totalProfit') {
        cmp = Number(a.totalProfit ?? 0) - Number(b.totalProfit ?? 0);
      } else {
        cmp = String(a[sortKey] || '').localeCompare(String(b[sortKey] || ''));
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [users, search, roleFilter, statusFilter, sortKey, sortDir]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  useEffect(() => {
    setPage((prev) => clampPageNumber(prev, filtered.length, pageSize));
  }, [filtered.length, pageSize]);
  const paged = useMemo(
    () => filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filtered, safePage, pageSize]
  );

  const hasFilters = Boolean(search || roleFilter !== 'all' || statusFilter !== 'all');

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const resetFilters = () => {
    setSearch('');
    setRoleFilter('all');
    setStatusFilter('all');
    setPage(1);
  };

  const handleFindInDatabase = async () => {
    const q = search.trim();
    if (q.length < 3 || dbSearching) return;
    setDbSearching(true);
    try {
      const found = await findUserProfilesInDatabase(q);
      if (found.length > 0) {
        onUsersDiscovered?.(found);
        setPage(1);
        onNotify(`Found ${found.length} matching account${found.length === 1 ? '' : 's'} in database.`, 'success');
      } else {
        onNotify('No exact match found for that email, phone, or UID in the database.', 'info');
      }
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Database lookup failed.'), 'error');
    } finally {
      setDbSearching(false);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allOnPageSelected = paged.length > 0 && paged.every((u) => selectedIds.has(u.id));
  const toggleSelectAllPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) {
        paged.forEach((u) => next.delete(u.id));
      } else {
        paged.forEach((u) => next.add(u.id));
      }
      return next;
    });
  };

  const exportList = (list: UserProfile[], filename: string) => {
    if (!list.length) return;
    exportRowsToCsv(
      list.map((u) => ({
        UserId: u.id,
        DisplayName: u.displayName,
        Email: u.email,
        BusinessName: u.businessName || '',
        Phone: u.phone || '',
        Address: u.address || '',
        Revenue: typeof u.totalRevenue === 'number' ? u.totalRevenue : '',
        Expenses: typeof u.totalExpenses === 'number' ? u.totalExpenses : '',
        NetProfit: typeof u.totalProfit === 'number' ? u.totalProfit : '',
        Role: u.role,
        Suspended: u.isSuspended ? 'Yes' : 'No',
        Joined: formatTs(u.createdAt),
        LastLogin: formatTs(u.lastLoginAt),
      })),
      filename
    );
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current) return;
    const rawCleanEmail = clipStr(newForm.email, LIMITS.email);
    const cleanEmail = rawCleanEmail.toLowerCase();
    const cleanName = clipStr(newForm.displayName, LIMITS.displayName);
    if (!cleanEmail || !cleanName || cleanEmail.length < 3 || !cleanEmail.includes('@')) {
      onNotify('Enter a valid display name and email address.', 'error');
      return;
    }
    if (isPrimaryAdminEmailAddress(cleanEmail)) {
      onNotify('The primary admin email cannot be created as a merchant user account.', 'error');
      return;
    }
    if (users.some((u) => u.email.trim().toLowerCase() === cleanEmail)) {
      onNotify('An account with this email already exists in the directory.', 'error');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const emailCandidates = Array.from(new Set([cleanEmail, rawCleanEmail]));
      const existingSnap = await getDocs(
        query(
          collection(db, 'userProfiles'),
          where('email', 'in', emailCandidates),
          limit(1)
        )
      );
      if (!existingSnap.empty) {
        onNotify('An account with this email already exists in the database.', 'error');
        return;
      }
      const id = generateDocId('usr');
      await setDoc(doc(db, 'userProfiles', id), {
        ownerId: id,
        email: cleanEmail,
        displayName: cleanName,
        businessName: clipStr(newForm.businessName, LIMITS.businessName),
        phone: clipStr(newForm.phone, LIMITS.phone),
        address: clipStr(newForm.address, LIMITS.address),
        role: 'user',
        isSuspended: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAdminAction({
        actor,
        action: 'user_create',
        targetType: 'user',
        targetId: id,
        targetLabel: cleanEmail,
        summary: `Created profile for ${cleanName} (user)`,
      });
      onNotify(`Account profile created for ${cleanEmail}.`, 'success');
      setNewForm({ displayName: '', email: '', businessName: '', phone: '', address: '' });
      onCreateOpenChange(false);
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to create account profile.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser || savingRef.current) return;
    const cleanName = clipStr(editingUser.displayName, LIMITS.displayName);
    if (!cleanName) {
      onNotify('Display name cannot be empty.', 'error');
      return;
    }
    const isSelf = editingUser.id === actor.uid;
    const isPrimary = isPrimaryAdminEmailAddress(editingUser.email);
    const nextRole: UserRole = isPrimary ? 'admin' : 'user';
    if (isSelf && editingUser.isSuspended) {
      onNotify('You cannot suspend your own active admin account.', 'error');
      return;
    }
    if (isSelf && nextRole !== 'admin') {
      onNotify('You cannot remove your own admin role.', 'error');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'userProfiles', editingUser.id), {
        displayName: cleanName,
        businessName: clipStr(editingUser.businessName || '', LIMITS.businessName),
        phone: clipStr(editingUser.phone || '', LIMITS.phone),
        address: clipStr(editingUser.address || '', LIMITS.address),
        role: nextRole,
        isSuspended: Boolean(editingUser.isSuspended),
        ...buildLegacyUserProfileCleanupPatch(() => deleteField()),
        updatedAt: serverTimestamp(),
      });
      await logAdminAction({
        actor,
        action: 'user_update',
        targetType: 'user',
        targetId: editingUser.id,
        targetLabel: editingUser.email,
        summary: `Updated ${editingUser.email} → role: ${nextRole}, ${editingUser.isSuspended ? 'suspended' : 'active'}`,
      });
      onNotify(`Updated ${editingUser.email}.`, 'success');
      setEditingUser(null);
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to update account.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleInlineUpdate = async (
    target: UserProfile,
    patch: Partial<Pick<UserProfile, 'role' | 'isSuspended'>>
  ) => {
    const isSelf = target.id === actor.uid;
    if (isSelf && patch.isSuspended) {
      onNotify('You cannot suspend your own active admin account.', 'error');
      return;
    }
    if (patch.role === 'admin' && !isPrimaryAdminEmailAddress(target.email)) {
      onNotify(`Admin access is exclusive to ${PRIMARY_ADMIN_EMAIL}.`, 'error');
      return;
    }
    if (isSelf && patch.role && patch.role !== 'admin') {
      onNotify('You cannot remove your own admin role.', 'error');
      return;
    }
    try {
      await updateDoc(doc(db, 'userProfiles', target.id), {
        ...patch,
        ...buildLegacyUserProfileCleanupPatch(() => deleteField()),
        updatedAt: serverTimestamp(),
      });
      const detailParts = Object.entries(patch).map(([k, v]) => `${k}: ${String(v)}`);
      await logAdminAction({
        actor,
        action: 'user_update',
        targetType: 'user',
        targetId: target.id,
        targetLabel: target.email,
        summary: `Inline updated ${target.email} (${detailParts.join(', ')})`,
      });
      onNotify(`Updated ${target.displayName}.`, 'success');
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Inline update failed.'), 'error');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingUser || savingRef.current) return;
    if (deletingUser.id === actor.uid) {
      onNotify('You cannot delete your own active admin profile.', 'error');
      setDeletingUser(null);
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await deleteDoc(doc(db, 'userProfiles', deletingUser.id));
      await logAdminAction({
        actor,
        action: 'user_delete',
        targetType: 'user',
        targetId: deletingUser.id,
        targetLabel: deletingUser.email,
        summary: `Deleted user profile ${deletingUser.email}`,
      });
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(deletingUser.id);
        return next;
      });
      onNotify(`Deleted profile ${deletingUser.email}.`, 'success');
      setDeletingUser(null);
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to delete user profile.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleBulkAction = async (kind: 'suspend' | 'restore') => {
    if (bulkBusyRef.current) return;
    const targets = users.filter((u) => selectedIds.has(u.id));
    if (!targets.length) return;
    const safeTargets =
      kind === 'suspend' ? targets.filter((u) => u.id !== actor.uid) : targets;
    if (!safeTargets.length) {
      onNotify('Cannot suspend your own active admin account.', 'error');
      return;
    }
    bulkBusyRef.current = true;
    setBulkBusy(true);
    try {
      const batch = writeBatch(db);
      safeTargets.forEach((u) => {
        const ref = doc(db, 'userProfiles', u.id);
        if (kind === 'suspend') {
          batch.update(ref, {
            isSuspended: true,
            ...buildLegacyUserProfileCleanupPatch(() => deleteField()),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.update(ref, {
            isSuspended: false,
            ...buildLegacyUserProfileCleanupPatch(() => deleteField()),
            updatedAt: serverTimestamp(),
          });
        }
      });
      await batch.commit();
      await logAdminAction({
        actor,
        action: 'user_bulk_update',
        targetType: 'user',
        targetId: 'bulk',
        targetLabel: `${safeTargets.length} accounts`,
        summary:
          kind === 'suspend'
            ? `Bulk suspended ${safeTargets.length} accounts`
            : `Bulk restored ${safeTargets.length} accounts`,
        details: safeTargets
          .slice(0, 12)
          .map((u) => u.email)
          .join(', '),
      });
      onNotify(`Updated ${safeTargets.length} account(s).`, 'success');
      setSelectedIds(new Set());
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Bulk action failed.'), 'error');
    } finally {
      bulkBusyRef.current = false;
      setBulkBusy(false);
    }
  };

  const selectedUsers = useMemo(
    () => users.filter((u) => selectedIds.has(u.id)),
    [users, selectedIds]
  );

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && search.trim().length >= 3 && filtered.length === 0) {
                e.preventDefault();
                void handleFindInDatabase();
              }
            }}
            placeholder="Search name, email, business, phone, address, or UID..."
            aria-label="Search users"
            className={`${inputClass} pl-10 pr-9 rounded-full`}
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setPage(1);
              }}
              aria-label="Clear user search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-[#94A3B8] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {search.trim().length >= 3 && onUsersDiscovered && (
            <button
              type="button"
              disabled={dbSearching}
              onClick={() => void handleFindInDatabase()}
              title="Search full Firestore directory by exact email, phone, or UID"
              className={secondaryBtnClass}
            >
              {dbSearching ? <Loader2 size={14} className="animate-spin" /> : <Database size={14} />}
              <span>{dbSearching ? 'Searching...' : 'Find in DB'}</span>
            </button>
          )}

          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value as 'all' | UserRole);
              setPage(1);
            }}
            className={`${selectClass} w-auto min-w-[116px] rounded-full`}
          >
            <option value="all">All Roles</option>
            <option value="user">User</option>
            <option value="admin">Admin</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | 'active' | 'suspended');
              setPage(1);
            }}
            className={`${selectClass} w-auto min-w-[126px] rounded-full`}
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>

          {hasFilters && (
            <button type="button" onClick={resetFilters} className={secondaryBtnClass}>
              <RotateCcw size={14} />
              <span>Reset</span>
            </button>
          )}

          {mode === 'grid' && (
            <div ref={colMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setColMenuOpen((v) => !v)}
                aria-expanded={colMenuOpen}
                className={secondaryBtnClass}
              >
                <Columns3 size={14} />
                <span>Columns</span>
              </button>
              {colMenuOpen && (
                <div className="absolute right-0 mt-2 w-48 bg-white border border-[#E2E8F0] rounded-[18px] shadow-capsule p-2.5 z-30 space-y-1">
                  {([
                    ['business', 'Business'],
                    ['phone', 'Phone'],
                    ['address', 'Address'],
                    ['profit', 'Net Profit'],
                    ['role', 'Role'],
                    ['status', 'Status'],
                    ['joined', 'Joined Date'],
                    ['lastLogin', 'Last Login'],
                  ] as const).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#F8FAFC] text-[13px] cursor-pointer text-[#0F172A]"
                    >
                      <input
                        type="checkbox"
                        checked={showCols[key]}
                        onChange={(e) =>
                          setShowCols((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                        className="accent-[#2563EB]"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => exportList(filtered, `billvuz-${mode}-users.csv`)}
            disabled={!filtered.length}
            className={secondaryBtnClass}
          >
            <Download size={14} />
            <span>CSV</span>
          </button>
        </div>
      </div>

      {/* Summary line */}
      <div className="flex items-center justify-between text-[12px] text-[#64748B] px-1">
        <span className="tabular-nums">
          Showing {paged.length} of {filtered.length} account{filtered.length === 1 ? '' : 's'}
          {hasFilters ? ` (filtered from ${users.length})` : ''}
        </span>
        <button
          type="button"
          onClick={() => onCreateOpenChange(true)}
          className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
        >
          <Plus size={14} />
          New Account Profile
        </button>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div className="bg-[#2563EB] text-white rounded-full px-4 py-2.5 shadow-capsule flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[13px] font-medium pl-1">
            <span className="tabular-nums">{selectedIds.size} selected</span>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-blue-100 hover:text-white p-1"
              aria-label="Clear selection"
            >
              <X size={14} />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkAction('suspend')}
              className="h-8 px-3.5 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[12px] font-semibold inline-flex items-center gap-1"
            >
              <PauseCircle size={13} />
              Suspend
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkAction('restore')}
              className="h-8 px-3.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-[12px] font-semibold inline-flex items-center gap-1"
            >
              <PlayCircle size={13} />
              Restore
            </button>
            <button
              type="button"
              onClick={() => exportList(selectedUsers, 'billvuz-selected-users.csv')}
              className="h-8 px-3.5 rounded-full bg-white text-[#0F172A] hover:bg-slate-100 text-[12px] font-semibold"
            >
              Export Selected
            </button>
          </div>
        </div>
      )}

      {/* Table / Grid */}
      {loading ? (
        <TableSkeleton rows={6} cols={7} />
      ) : (
        <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className={`w-full ${mode === 'grid' ? 'text-[12px]' : 'text-[13px]'}`}>
              <thead>
                <tr className="border-b border-[#EEF2F6] bg-[#F8FAFC] text-left">
                  <th className="py-3 pl-5 pr-2 w-10">
                    <input
                      type="checkbox"
                      checked={allOnPageSelected}
                      onChange={toggleSelectAllPage}
                      aria-label="Select all visible accounts"
                      className="accent-[#2563EB] rounded"
                    />
                  </th>
                  <th className="table-header-cell py-3 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('displayName')}
                      className="inline-flex items-center gap-1 hover:text-[#2563EB]"
                    >
                      User <ArrowUpDown size={11} />
                    </button>
                  </th>
                  <th className="table-header-cell py-3 px-3">
                    <button
                      type="button"
                      onClick={() => toggleSort('email')}
                      className="inline-flex items-center gap-1 hover:text-[#2563EB]"
                    >
                      Email <ArrowUpDown size={11} />
                    </button>
                  </th>
                  {showCols.business && <th className="table-header-cell py-3 px-3">Business</th>}
                  {showCols.phone && <th className="table-header-cell py-3 px-3">Phone</th>}
                  {showCols.address && <th className="table-header-cell py-3 px-3">Address</th>}
                  {showCols.profit && (
                    <th className="table-header-cell py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleSort('totalProfit')}
                        className="inline-flex items-center gap-1 hover:text-[#2563EB] ml-auto"
                      >
                        Net Profit <ArrowUpDown size={11} />
                      </button>
                    </th>
                  )}
                  {showCols.role && (
                    <th className="table-header-cell py-3 px-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('role')}
                        className="inline-flex items-center gap-1 hover:text-[#2563EB]"
                      >
                        Role <ArrowUpDown size={11} />
                      </button>
                    </th>
                  )}
                  {showCols.status && <th className="table-header-cell py-3 px-3">Status</th>}
                  {showCols.joined && (
                    <th className="table-header-cell py-3 px-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('createdAt')}
                        className="inline-flex items-center gap-1 hover:text-[#2563EB]"
                      >
                        Joined <ArrowUpDown size={11} />
                      </button>
                    </th>
                  )}
                  {showCols.lastLogin && (
                    <th className="table-header-cell py-3 px-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('lastLoginAt')}
                        className="inline-flex items-center gap-1 hover:text-[#2563EB]"
                      >
                        Last Login <ArrowUpDown size={11} />
                      </button>
                    </th>
                  )}
                  <th className="table-header-cell py-3 pl-3 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {paged.map((u) => {
                  const isSelf = u.id === actor.uid;
                  return (
                    <tr
                      key={u.id}
                      className={`hover:bg-[#F8FAFC] transition-colors ${
                        selectedIds.has(u.id) ? 'bg-[#EFF6FF]/50' : ''
                      }`}
                    >
                      <td className="py-2.5 pl-5 pr-2">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(u.id)}
                          onChange={() => toggleSelect(u.id)}
                          aria-label={`Select ${u.email}`}
                          className="accent-[#2563EB] rounded"
                        />
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[#0F172A] whitespace-nowrap">
                        <div>
                          {u.displayName}
                          {isSelf && (
                            <span className="ml-1.5 text-[11px] font-medium text-[#2563EB]">(You)</span>
                          )}
                        </div>
                        {search.trim().length > 0 && (
                          <div className="text-[11px] font-mono font-normal text-[#94A3B8]">
                            {u.id}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-[#475569] font-mono text-[12px]">{u.email}</td>
                      {showCols.business && (
                        <td className="py-2.5 px-3 text-[#475569] max-w-[160px] truncate">
                          {u.businessName || '—'}
                        </td>
                      )}
                      {showCols.phone && (
                        <td className="py-2.5 px-3 text-[#475569] tabular-nums whitespace-nowrap">
                          {u.phone || '—'}
                        </td>
                      )}
                      {showCols.address && (
                        <td
                          className="py-2.5 px-3 text-[#475569] max-w-[180px] truncate"
                          title={u.address || ''}
                        >
                          {u.address || '—'}
                        </td>
                      )}
                      {showCols.profit && (
                        <td
                          className={`py-2.5 px-3 text-right font-semibold tabular-nums whitespace-nowrap ${
                            typeof u.totalProfit !== 'number'
                              ? 'text-[#94A3B8]'
                              : u.totalProfit < 0
                              ? 'text-[#DC2626]'
                              : 'text-[#16A34A]'
                          }`}
                        >
                          {typeof u.totalProfit === 'number'
                            ? formatCurrency(u.totalProfit, u.currency || '₹')
                            : '—'}
                        </td>
                      )}
                      {showCols.role && (
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {isPrimaryAdminEmailAddress(u.email) ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]">
                              Primary Admin
                            </span>
                          ) : u.role === 'admin' && mode === 'grid' ? (
                            <button
                              type="button"
                              onClick={() => handleInlineUpdate(u, { role: 'user' })}
                              title="Reset legacy admin role to standard User"
                              className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A] hover:bg-[#FDE68A]/70 transition-colors"
                            >
                              Reset to User
                            </button>
                          ) : u.role === 'admin' ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]">
                              Admin (Legacy)
                            </span>
                          ) : (
                            <span className="text-[12px] text-[#475569]">User</span>
                          )}
                        </td>
                      )}
                      {showCols.status && (
                        <td className="py-2.5 px-3">
                          {mode === 'grid' ? (
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => handleInlineUpdate(u, { isSuspended: !u.isSuspended })}
                              className={`text-[12px] font-medium disabled:opacity-60 ${
                                u.isSuspended ? 'text-[#DC2626]' : 'text-[#16A34A]'
                              }`}
                            >
                              {u.isSuspended ? 'Suspended' : 'Active'}
                            </button>
                          ) : (
                            <StatusText status={u.isSuspended ? 'suspended' : 'active'} />
                          )}
                        </td>
                      )}
                      {showCols.joined && (
                        <td className="py-2.5 px-3 text-[#64748B] tabular-nums whitespace-nowrap">
                          {formatTs(u.createdAt)}
                        </td>
                      )}
                      {showCols.lastLogin && (
                        <td className="py-2.5 px-3 text-[#64748B] tabular-nums whitespace-nowrap">
                          {formatTs(u.lastLoginAt)}
                        </td>
                      )}
                      <td className="py-2.5 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onInspectUser(u.id)}
                            title="View account details"
                            className="p-1.5 text-[#64748B] hover:text-[#2563EB] hover:bg-[#EFF6FF] rounded-lg transition-colors"
                          >
                            <FolderSearch size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingUser({ ...u })}
                            title="Edit account"
                            className="p-1.5 text-[#64748B] hover:text-[#2563EB] hover:bg-[#EFF6FF] rounded-lg transition-colors"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() => setDeletingUser(u)}
                            title={isSelf ? 'Cannot delete own account' : 'Delete profile'}
                            className="p-1.5 text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg transition-colors disabled:opacity-40 disabled:pointer-events-none"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {paged.length === 0 && (
                  <tr>
                    <td colSpan={12} className="py-12 text-center text-[13px] text-[#64748B]">
                      <div className="flex flex-col items-center gap-3">
                        <span>
                          {hasFilters
                            ? 'No loaded accounts match the current filters.'
                            : 'No user accounts registered yet.'}
                        </span>
                        {search.trim().length >= 3 && onUsersDiscovered && (
                          <button
                            type="button"
                            disabled={dbSearching}
                            onClick={() => void handleFindInDatabase()}
                            className={secondaryBtnClass}
                          >
                            {dbSearching ? (
                              <Loader2 size={14} className="animate-spin" />
                            ) : (
                              <Database size={14} />
                            )}
                            <span>
                              {dbSearching
                                ? 'Searching database...'
                                : 'Find exact email, phone, or UID in database'}
                            </span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {pageCount > 1 && (
            <div className="px-5 py-3 border-t border-[#EEF2F6]">
              <Pagination
                page={safePage}
                totalItems={filtered.length}
                pageSize={pageSize}
                onPageChange={setPage}
              />
            </div>
          )}
        </div>
      )}

      {/* Create Account Modal */}
      <Modal
        open={createOpen}
        onClose={() => onCreateOpenChange(false)}
        title="Create Account Profile"
        description="Manually add a user profile entry to the platform directory."
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Display Name</label>
              <input
                required
                className={inputClass}
                value={newForm.displayName}
                onChange={(e) => setNewForm((p) => ({ ...p, displayName: e.target.value }))}
                placeholder="Aarav Nair"
              />
            </div>
            <div>
              <label className={labelClass}>Email Address</label>
              <input
                required
                type="email"
                className={inputClass}
                value={newForm.email}
                onChange={(e) => setNewForm((p) => ({ ...p, email: e.target.value }))}
                placeholder="owner@business.com"
              />
            </div>
            <div>
              <label className={labelClass}>Business Name</label>
              <input
                className={inputClass}
                value={newForm.businessName}
                onChange={(e) => setNewForm((p) => ({ ...p, businessName: e.target.value }))}
                placeholder="Optional store name"
              />
            </div>
            <div>
              <label className={labelClass}>Phone</label>
              <input
                className={inputClass}
                value={newForm.phone}
                onChange={(e) => setNewForm((p) => ({ ...p, phone: e.target.value }))}
                placeholder="+91 98765 00000"
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Address</label>
              <input
                className={inputClass}
                value={newForm.address}
                onChange={(e) => setNewForm((p) => ({ ...p, address: e.target.value }))}
                placeholder="Street, city, state, postal code"
              />
            </div>
            <div className="sm:col-span-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5 text-[12px] text-[#475569]">
              Role: <span className="font-semibold text-[#0F172A]">User</span> — Administrative privileges are exclusive to{' '}
              <span className="font-mono text-[#0F172A]">{PRIMARY_ADMIN_EMAIL}</span>.
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#EEF2F6]">
            <button type="button" onClick={() => onCreateOpenChange(false)} className={secondaryBtnClass}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={primaryBtnClass}>
              {saving ? 'Creating...' : 'Create Profile'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Account Modal */}
      <Modal
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title="Manage User Account"
        description={editingUser?.email}
      >
        <form onSubmit={handleUpdateUser} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Display Name</label>
              <input
                required
                value={editingUser?.displayName || ''}
                onChange={(e) =>
                  setEditingUser((p) => (p ? { ...p, displayName: e.target.value } : p))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Business Name</label>
              <input
                value={editingUser?.businessName || ''}
                onChange={(e) =>
                  setEditingUser((p) => (p ? { ...p, businessName: e.target.value } : p))
                }
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Phone</label>
              <input
                value={editingUser?.phone || ''}
                onChange={(e) =>
                  setEditingUser((p) => (p ? { ...p, phone: e.target.value } : p))
                }
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Address</label>
              <input
                value={editingUser?.address || ''}
                onChange={(e) =>
                  setEditingUser((p) => (p ? { ...p, address: e.target.value } : p))
                }
                className={inputClass}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass}>Access Role</label>
              <div className="flex items-center justify-between gap-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5 text-[13px] text-[#0F172A]">
                {editingUser && isPrimaryAdminEmailAddress(editingUser.email) ? (
                  <span className="font-semibold text-[#1D4ED8]">Primary Admin (Verified Owner)</span>
                ) : (
                  <>
                    <span>
                      Standard <span className="font-semibold">User</span>
                      <span className="block text-[11px] text-[#64748B]">
                        Admin access is exclusive to {PRIMARY_ADMIN_EMAIL}
                      </span>
                    </span>
                    {editingUser?.role === 'admin' && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditingUser((p) => (p ? { ...p, role: 'user' } : p))
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#FEF3C7] text-[#B45309] text-[12px] font-semibold border border-[#FDE68A]"
                      >
                        Reset to User
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
          <div className="pt-2 space-y-3 border-t border-[#EEF2F6]">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                disabled={editingUser?.id === actor.uid}
                checked={Boolean(editingUser?.isSuspended)}
                onChange={(e) =>
                  setEditingUser((p) => (p ? { ...p, isSuspended: e.target.checked } : p))
                }
                className="rounded border-[#E2E8F0] accent-[#DC2626]"
              />
              <span className="text-[13px] text-[#0F172A]">Suspend this account</span>
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[#EEF2F6]">
            <button type="button" onClick={() => setEditingUser(null)} className={secondaryBtnClass}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className={primaryBtnClass}>
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirm */}
      <ConfirmDialog
        open={Boolean(deletingUser)}
        title="Delete User Profile"
        message={`This removes ${deletingUser?.email || 'this account'} from the admin user directory and records the deletion in the audit log.`}
        confirmLabel={saving ? 'Deleting...' : 'Delete Profile'}
        loading={saving}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeletingUser(null)}
      />
    </div>
  );
}
