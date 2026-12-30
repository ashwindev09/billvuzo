import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  deleteField,
  doc,
  getDoc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  RefreshCw,
  Save,
  FolderSearch,
  Building2,
  TrendingUp,
  Wallet,
  Receipt,
  ShieldCheck,
  Search,
  X,
  Database,
  Loader2,
} from 'lucide-react';
import { format } from 'date-fns';
import { db, getUserFriendlyError } from '../../lib/firebase';
import { logAdminAction } from '../../lib/adminAudit';
import { filterAndRankAdminUsers } from '../../lib/adminUserSearch';
import { findUserProfilesInDatabase } from '../../lib/adminUserLookup';
import { parseFirestoreDate } from '../../utils/date';
import {
  buildLegacyUserProfileCleanupPatch,
  clipStr,
  formatCurrency,
  LIMITS,
} from '../../lib/validation';
import {
  AuthUser,
  UserProfile,
  WorkspaceSettings,
} from '../../types';
import {
  StatusText,
  TableSkeleton,
  inputClass,
  labelClass,
  primaryBtnClass,
  secondaryBtnClass,
  selectClass,
  textareaClass,
} from '../ui/WorkspaceUI';

function fmtDate(val: unknown): string {
  const d = parseFirestoreDate(val);
  return d.getTime() > 0 ? format(d, 'dd MMM yyyy') : '—';
}

export function AdminWorkspaceInspector({
  actor,
  users,
  selectedUserId,
  onSelectUserId,
  onUsersDiscovered,
  onNotify,
}: {
  actor: AuthUser;
  users: UserProfile[];
  selectedUserId: string;
  onSelectUserId: (uid: string) => void;
  onUsersDiscovered?: (found: UserProfile[]) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profileDoc, setProfileDoc] = useState<UserProfile | null>(null);
  const [hasLiveProfileDoc, setHasLiveProfileDoc] = useState(false);
  const [wsSettings, setWsSettings] = useState<WorkspaceSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [accountSearch, setAccountSearch] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [dbSearching, setDbSearching] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  const [detailsDraft, setDetailsDraft] = useState({
    businessName: '',
    businessType: 'Retail',
    userName: '',
    businessPhone: '',
    businessAddress: '',
  });

  useEffect(() => {
    if (!pickerOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    return () => window.removeEventListener('mousedown', onMouseDown);
  }, [pickerOpen]);

  const filteredUsers = useMemo(
    () => filterAndRankAdminUsers(users, accountSearch),
    [users, accountSearch]
  );

  const handleFindInDatabase = async () => {
    const q = accountSearch.trim();
    if (q.length < 3 || dbSearching) return;
    setDbSearching(true);
    try {
      const found = await findUserProfilesInDatabase(q);
      if (found.length > 0) {
        onUsersDiscovered?.(found);
        onSelectUserId(found[0].id);
        setPickerOpen(false);
        onNotify(`Loaded ${found[0].displayName} from database.`, 'success');
      } else {
        onNotify('No exact match found for that email, phone, or UID.', 'info');
      }
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Database lookup failed.'), 'error');
    } finally {
      setDbSearching(false);
    }
  };

  const activeUser = profileDoc || users.find((u) => u.id === selectedUserId) || null;
  const currency = activeUser?.currency || wsSettings?.currency || '₹';

  const loadAccountDetails = useCallback(
    async (uid: string) => {
      if (!uid) return;
      setLoading(true);
      setError(null);
      try {
        const [profSnap, settingsSnap] = await Promise.all([
          getDoc(doc(db, 'userProfiles', uid)),
          getDoc(doc(db, `workspaces/${uid}/settings`, 'main')).catch(() => null),
        ]);

        const exists = profSnap.exists();
        const profData = exists
          ? ({ id: profSnap.id, ...(profSnap.data() as Omit<UserProfile, 'id'>) } as UserProfile)
          : users.find((u) => u.id === uid) || null;
        setHasLiveProfileDoc(exists);
        setProfileDoc(profData);

        if (settingsSnap && settingsSnap.exists()) {
          const settingsData = { id: settingsSnap.id, ...(settingsSnap.data() as WorkspaceSettings) };
          setWsSettings(settingsData);
          setDetailsDraft({
            businessName: settingsData.businessName || profData?.businessName || '',
            businessType: settingsData.businessType || 'Retail',
            userName: settingsData.userName || profData?.displayName || '',
            businessPhone: settingsData.businessPhone || profData?.phone || '',
            businessAddress: settingsData.businessAddress || profData?.address || '',
          });
        } else {
          setWsSettings(null);
          setDetailsDraft({
            businessName: profData?.businessName || '',
            businessType: 'Retail',
            userName: profData?.displayName || '',
            businessPhone: profData?.phone || '',
            businessAddress: profData?.address || '',
          });
        }
      } catch (err) {
        setError(getUserFriendlyError(err, 'Failed to load account details.'));
      } finally {
        setLoading(false);
      }
    },
    [users]
  );

  useEffect(() => {
    if (selectedUserId) {
      void loadAccountDetails(selectedUserId);
    } else {
      setHasLiveProfileDoc(false);
      setProfileDoc(null);
      setWsSettings(null);
    }
  }, [selectedUserId, loadAccountDetails]);

  const handleSaveDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId || !activeUser || savingRef.current) return;
    const cleanBusinessName = clipStr(detailsDraft.businessName, LIMITS.businessName);
    const cleanUserName = clipStr(detailsDraft.userName, LIMITS.displayName);
    const cleanBusinessType = clipStr(detailsDraft.businessType || 'Retail', LIMITS.businessType);
    const cleanPhone = clipStr(detailsDraft.businessPhone, LIMITS.phone);
    const cleanAddress = clipStr(detailsDraft.businessAddress, LIMITS.address);

    if (!cleanBusinessName) {
      onNotify('Business name is required.', 'error');
      return;
    }

    savingRef.current = true;
    setSaving(true);
    try {
      if (hasLiveProfileDoc) {
        const profilePatch: Record<string, unknown> = {
          businessName: cleanBusinessName,
          phone: cleanPhone,
          address: cleanAddress,
          ...buildLegacyUserProfileCleanupPatch(() => deleteField()),
          updatedAt: serverTimestamp(),
        };
        if (cleanUserName) {
          profilePatch.displayName = cleanUserName;
        }
        await updateDoc(doc(db, 'userProfiles', selectedUserId), profilePatch);
      }

      if (wsSettings) {
        await updateDoc(doc(db, `workspaces/${selectedUserId}/settings`, 'main'), {
          businessName: cleanBusinessName,
          businessType: cleanBusinessType,
          userName: cleanUserName,
          businessPhone: cleanPhone,
          businessAddress: cleanAddress,
          updatedAt: serverTimestamp(),
        });
      }

      await logAdminAction({
        actor,
        action: 'user_update',
        targetType: 'user',
        targetId: selectedUserId,
        targetLabel: activeUser.email,
        summary: `Updated account details for ${activeUser.email}`,
        details: `businessName=${cleanBusinessName}, phone=${cleanPhone}`,
      });
      onNotify('Account details updated.', 'success');
      void loadAccountDetails(selectedUserId);
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Could not update account details.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const hasProfitSummary =
    typeof activeUser?.totalProfit === 'number' ||
    typeof activeUser?.totalRevenue === 'number' ||
    typeof activeUser?.totalExpenses === 'number';
  const totalRevenue = Number(activeUser?.totalRevenue ?? 0);
  const totalExpenses = Number(activeUser?.totalExpenses ?? 0);
  const totalProfit = Number(activeUser?.totalProfit ?? 0);

  return (
    <div className="space-y-5">
      {/* Account Picker Bar */}
      <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-10 h-10 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
            <Building2 size={18} strokeWidth={1.85} />
          </span>
          <div className="min-w-0">
            <p className="text-[12px] font-medium text-[#64748B]">Selected Merchant Account</p>
            <p className="text-[15px] font-semibold text-[#0F172A] truncate">
              {activeUser
                ? `${activeUser.displayName} · ${activeUser.email}`
                : 'Search or select an account to view details'}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
          <div ref={pickerRef} className="relative min-w-[240px] sm:w-64">
            <Search
              size={14}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none"
            />
            <input
              type="text"
              value={accountSearch}
              onFocus={() => setPickerOpen(true)}
              onChange={(e) => {
                setAccountSearch(e.target.value);
                setPickerOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setPickerOpen(false);
                if (e.key === 'Enter' && accountSearch.trim()) {
                  e.preventDefault();
                  if (filteredUsers.length > 0) {
                    onSelectUserId(filteredUsers[0].id);
                    setPickerOpen(false);
                  } else {
                    void handleFindInDatabase();
                  }
                }
              }}
              placeholder="Find user by name, email, UID..."
              aria-label="Find merchant account"
              className={`${inputClass} pl-9 pr-8 rounded-full`}
            />
            {accountSearch && (
              <button
                type="button"
                onClick={() => setAccountSearch('')}
                aria-label="Clear account search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full flex items-center justify-center text-[#94A3B8] hover:text-[#0F172A]"
              >
                <X size={12} />
              </button>
            )}

            {pickerOpen && (
              <div className="absolute left-0 right-0 mt-2 max-h-72 overflow-y-auto bg-white border border-[#E2E8F0] rounded-[18px] shadow-capsule z-30 divide-y divide-[#EEF2F6]">
                {filteredUsers.length > 0 ? (
                  filteredUsers.slice(0, 15).map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        onSelectUserId(u.id);
                        setPickerOpen(false);
                      }}
                      className={`w-full px-3.5 py-2.5 text-left hover:bg-[#F8FAFC] transition-colors ${
                        u.id === selectedUserId ? 'bg-[#EFF6FF]/60' : ''
                      }`}
                    >
                      <p className="text-[13px] font-semibold text-[#0F172A] truncate">
                        {u.displayName}
                      </p>
                      <p className="text-[11px] text-[#64748B] truncate">
                        {[u.email, u.businessName || '', u.phone || ''].filter(Boolean).join(' · ')}
                      </p>
                    </button>
                  ))
                ) : (
                  <div className="p-3.5 text-center space-y-2">
                    <p className="text-[12px] text-[#64748B]">
                      No loaded user matched "{accountSearch.trim()}".
                    </p>
                    {accountSearch.trim().length >= 3 && onUsersDiscovered && (
                      <button
                        type="button"
                        disabled={dbSearching}
                        onClick={() => void handleFindInDatabase()}
                        className={`${secondaryBtnClass} w-full h-9 text-[12px]`}
                      >
                        {dbSearching ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <Database size={13} />
                        )}
                        <span>{dbSearching ? 'Searching...' : 'Search Database'}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <select
            value={selectedUserId}
            onChange={(e) => onSelectUserId(e.target.value)}
            aria-label="Choose merchant account"
            className={`${selectClass} min-w-[200px] rounded-full`}
          >
            <option value="">Choose merchant account...</option>
            {filteredUsers.map((u) => (
              <option key={u.id} value={u.id}>
                {u.displayName} ({u.email})
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!selectedUserId || loading}
            onClick={() => void loadAccountDetails(selectedUserId)}
            className={secondaryBtnClass}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {!selectedUserId ? (
        <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card py-16 px-6 flex flex-col items-center text-center gap-3">
          <span className="w-12 h-12 rounded-2xl bg-[#F4F6F9] text-[#64748B] flex items-center justify-center">
            <FolderSearch size={22} />
          </span>
          <h3 className="text-[16px] font-semibold text-[#0F172A]">Search or select a merchant account</h3>
          <p className="text-[13px] text-[#64748B] max-w-md">
            Use the Find User box above or pick any registered user to view their business profile, email, phone number, address, and profit summary.
          </p>
        </div>
      ) : loading ? (
        <TableSkeleton rows={4} cols={3} />
      ) : (
        <div className="space-y-5">
          {error && (
            <div className="p-4 rounded-[18px] bg-[#FEF2F2] border border-[#FECACA] text-[13px] text-[#DC2626]">
              {error}
            </div>
          )}

          {/* Privacy Notice */}
          <div className="bg-[#EFF6FF] border border-[#BFDBFE] rounded-[20px] px-5 py-3.5 flex items-center gap-3 text-[13px] text-[#1E40AF]">
            <ShieldCheck size={18} className="shrink-0 text-[#2563EB]" />
            <span>
              Privacy protected: Admins can only view merchant identity, contact details, address, and aggregated profit totals.
            </span>
          </div>

          {/* Profit Summary Tiles */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-[#E2E8F0]/85 rounded-[22px] p-5 shadow-card space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-[#64748B]">Gross Revenue</span>
                <span className="w-8 h-8 rounded-full bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                  <TrendingUp size={15} strokeWidth={1.9} />
                </span>
              </div>
              <p className="text-[26px] font-bold tracking-tight text-[#0F172A] tabular-nums">
                {hasProfitSummary ? formatCurrency(totalRevenue, currency) : '—'}
              </p>
              <p className="text-[12px] text-[#64748B]">Total non-cancelled sales</p>
            </div>

            <div className="bg-white border border-[#E2E8F0]/85 rounded-[22px] p-5 shadow-card space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-[#64748B]">Total Operating Costs</span>
                <span className="w-8 h-8 rounded-full bg-[#FFFBEB] text-[#D97706] flex items-center justify-center">
                  <Receipt size={15} strokeWidth={1.9} />
                </span>
              </div>
              <p className="text-[26px] font-bold tracking-tight text-[#0F172A] tabular-nums">
                {hasProfitSummary ? formatCurrency(totalExpenses, currency) : '—'}
              </p>
              <p className="text-[12px] text-[#64748B]">Aggregated expenses &amp; paid payroll</p>
            </div>

            <div className="bg-white border border-[#E2E8F0]/85 rounded-[22px] p-5 shadow-card space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-[#64748B]">Net Profit</span>
                <span
                  className={`w-8 h-8 rounded-full flex items-center justify-center ${
                    totalProfit < 0
                      ? 'bg-[#FEF2F2] text-[#DC2626]'
                      : 'bg-[#F0FDF4] text-[#16A34A]'
                  }`}
                >
                  <Wallet size={15} strokeWidth={1.9} />
                </span>
              </div>
              <p
                className={`text-[26px] font-bold tracking-tight tabular-nums ${
                  !hasProfitSummary
                    ? 'text-[#0F172A]'
                    : totalProfit < 0
                    ? 'text-[#DC2626]'
                    : 'text-[#16A34A]'
                }`}
              >
                {hasProfitSummary ? formatCurrency(totalProfit, currency) : '—'}
              </p>
              <p className="text-[12px] text-[#64748B]">
                {hasProfitSummary ? 'Revenue minus operating costs' : 'Synced when merchant opens app'}
              </p>
            </div>
          </div>

          {/* Identity & Contact Form */}
          <form
            onSubmit={handleSaveDetails}
            className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card p-6 space-y-5 max-w-3xl"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-4 border-b border-[#EEF2F6] text-[13px]">
              <div>
                <p className="text-[#64748B] text-[12px]">Account Status</p>
                <StatusText status={activeUser?.isSuspended ? 'suspended' : 'active'} />
              </div>
              <div>
                <p className="text-[#64748B] text-[12px]">Setup Status</p>
                <StatusText status={wsSettings?.setupComplete ? 'active' : 'pending'} />
              </div>
              <div>
                <p className="text-[#64748B] text-[12px]">Joined</p>
                <p className="font-semibold text-[#0F172A] tabular-nums">
                  {fmtDate(activeUser?.createdAt)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Owner Display Name</label>
                <input
                  required
                  className={inputClass}
                  value={detailsDraft.userName}
                  onChange={(e) => setDetailsDraft((p) => ({ ...p, userName: e.target.value }))}
                />
              </div>
              <div>
                <label className={labelClass}>Email Address</label>
                <input
                  className={`${inputClass} font-mono`}
                  value={activeUser?.email || ''}
                  disabled
                />
              </div>
              <div>
                <label className={labelClass}>Business Name</label>
                <input
                  required
                  className={inputClass}
                  value={detailsDraft.businessName}
                  onChange={(e) => setDetailsDraft((p) => ({ ...p, businessName: e.target.value }))}
                />
              </div>
              <div>
                <label className={labelClass}>Phone Number</label>
                <input
                  className={inputClass}
                  value={detailsDraft.businessPhone}
                  onChange={(e) => setDetailsDraft((p) => ({ ...p, businessPhone: e.target.value }))}
                  placeholder="+91 98765 43210"
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>Business Address</label>
                <textarea
                  rows={2}
                  className={textareaClass}
                  value={detailsDraft.businessAddress}
                  onChange={(e) => setDetailsDraft((p) => ({ ...p, businessAddress: e.target.value }))}
                  placeholder="Street, city, state, postal code"
                />
              </div>
              <div>
                <label className={labelClass}>Business Type</label>
                <input
                  className={inputClass}
                  value={detailsDraft.businessType}
                  onChange={(e) => setDetailsDraft((p) => ({ ...p, businessType: e.target.value }))}
                  disabled={!wsSettings}
                />
              </div>
              <div>
                <label className={labelClass}>Tax ID / GSTIN</label>
                <input
                  className={`${inputClass} font-mono`}
                  value={wsSettings?.businessTaxId || 'Unregistered'}
                  disabled
                />
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-[#EEF2F6]">
              <button type="submit" disabled={saving} className={primaryBtnClass}>
                <Save size={14} />
                <span>{saving ? 'Saving...' : 'Save Account Details'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
