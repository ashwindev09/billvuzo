import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Database,
  FolderSearch,
  Loader2,
  Search,
  Users,
  X,
} from 'lucide-react';
import { filterAndRankAdminUsers } from '../../lib/adminUserSearch';
import { findUserProfilesInDatabase } from '../../lib/adminUserLookup';
import { formatCurrency } from '../../lib/validation';
import { UserProfile } from '../../types';
import {
  Modal,
  StatusText,
  inputClass,
  secondaryBtnClass,
} from '../ui/WorkspaceUI';

interface AdminUserFinderModalProps {
  open: boolean;
  onClose: () => void;
  users: UserProfile[];
  onInspectUser: (userId: string) => void;
  onOpenInDirectory: (query: string) => void;
  onUsersDiscovered: (found: UserProfile[]) => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

export function AdminUserFinderModal({
  open,
  onClose,
  users,
  onInspectUser,
  onOpenInDirectory,
  onUsersDiscovered,
  onNotify,
}: AdminUserFinderModalProps) {
  const [query, setQuery] = useState('');
  const [dbSearching, setDbSearching] = useState(false);
  const [dbQueriedFor, setDbQueriedFor] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setDbQueriedFor(null);
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(id);
  }, [open]);

  const trimmedQuery = query.trim();

  const matches = useMemo(
    () => filterAndRankAdminUsers(users, trimmedQuery, 20),
    [users, trimmedQuery]
  );

  const handleExactDbFind = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (trimmedQuery.length < 3 || dbSearching) return;
    setDbSearching(true);
    try {
      const found = await findUserProfilesInDatabase(trimmedQuery);
      setDbQueriedFor(trimmedQuery);
      if (found.length > 0) {
        onUsersDiscovered(found);
        onNotify(`Found ${found.length} account${found.length === 1 ? '' : 's'} in database.`, 'success');
      } else {
        onNotify('No exact match found for that email, phone, or UID in the database.', 'info');
      }
    } finally {
      setDbSearching(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Find User Account"
      description="Search by name, email, business, phone, address, or user UID."
      size="lg"
    >
      <div className="space-y-4">
        <form onSubmit={handleExactDbFind} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8] pointer-events-none"
            />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setDbQueriedFor(null);
              }}
              placeholder="Type name, email, business, phone, or UID..."
              aria-label="Find user by name, email, business, phone, or UID"
              className={`${inputClass} pl-10 pr-9 rounded-full`}
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setDbQueriedFor(null);
                  inputRef.current?.focus();
                }}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-[#94A3B8] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
              >
                <X size={13} />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={trimmedQuery.length < 3 || dbSearching}
            title="Lookup exact email, phone, or user UID directly in Firestore"
            className={`${secondaryBtnClass} shrink-0`}
          >
            {dbSearching ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Database size={14} />
            )}
            <span>{dbSearching ? 'Searching...' : 'Search Database'}</span>
          </button>
        </form>

        <div className="flex items-center justify-between gap-3 text-[12px] text-[#64748B] px-1">
          <span className="tabular-nums">
            {trimmedQuery
              ? `${matches.length} matching account${matches.length === 1 ? '' : 's'}`
              : `Showing ${matches.length} of ${users.length} loaded accounts`}
          </span>
          {trimmedQuery && (
            <button
              type="button"
              onClick={() => {
                onOpenInDirectory(trimmedQuery);
                onClose();
              }}
              className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap"
            >
              <Users size={13} />
              <span>Filter in Directory</span>
            </button>
          )}
        </div>

        <div className="max-h-[52vh] overflow-y-auto border border-[#E2E8F0] rounded-[18px] divide-y divide-[#EEF2F6] bg-white">
          {matches.length === 0 ? (
            <div className="py-10 px-6 text-center space-y-2.5">
              <p className="text-[13px] font-medium text-[#0F172A]">
                No loaded accounts matched "{trimmedQuery}"
              </p>
              <p className="text-[12px] text-[#64748B]">
                {dbQueriedFor === trimmedQuery
                  ? 'No exact UID, email, or phone record was found in Firestore either.'
                  : 'Try another keyword or click Search Database for an exact email, phone, or UID lookup.'}
              </p>
            </div>
          ) : (
            matches.map((u) => {
              const metaParts = [
                u.email,
                u.businessName?.trim() || '',
                u.phone?.trim() || '',
                typeof u.totalProfit === 'number'
                  ? `Profit ${formatCurrency(u.totalProfit, u.currency || '₹')}`
                  : '',
              ].filter(Boolean);

              return (
                <div
                  key={u.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-[#F8FAFC] transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[13px] font-semibold text-[#0F172A] truncate">
                        {u.displayName}
                      </span>
                      <StatusText status={u.isSuspended ? 'suspended' : 'active'} />
                    </div>
                    <p className="text-[12px] text-[#64748B] truncate">
                      {metaParts.join(' · ')}
                    </p>
                    <p className="text-[11px] font-mono text-[#94A3B8] truncate">
                      UID: {u.id}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onOpenInDirectory(u.email || u.displayName);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 h-8 rounded-full text-[12px] font-medium text-[#475569] bg-white border border-[#E2E8F0] hover:border-[#93C5FD] hover:text-[#2563EB] whitespace-nowrap"
                    >
                      <Users size={12} />
                      <span>Directory</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onInspectUser(u.id);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 px-2.5 h-8 rounded-full text-[12px] font-semibold text-[#2563EB] bg-[#EFF6FF] hover:bg-[#DBEAFE] whitespace-nowrap"
                    >
                      <FolderSearch size={12} />
                      <span>Details</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
}
