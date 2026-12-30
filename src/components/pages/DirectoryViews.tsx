import React, { useMemo, useRef, useState } from 'react';
import {
  Plus,
  Search,
  Download,
  Users,
  Building2,
  Warehouse as WarehouseIcon,
  GitBranch,
  Pencil,
  Trash2,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { Branch, Client, EntityStatus, Supplier, Warehouse } from '../../types';
import { exportRowsToCsv, formatCurrency } from '../../lib/validation';
import { calculateOutstandingBalance, roundCurrency } from '../../lib/billing';
import { parseDraftNumber } from '../../lib/auditHelpers';
import { getUserFriendlyError } from '../../lib/firebase';
import {
  PageHeader,
  StatTile,
  StatusText,
  EmptyState,
  Modal,
  ConfirmDialog,
  TableSkeleton,
  inputClass,
  selectClass,
  textareaClass,
  primaryBtnClass,
  secondaryBtnClass,
  labelClass,
} from '../ui/WorkspaceUI';

interface NotifyProps {
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export function ClientsView({ onNotify }: NotifyProps) {
  const { settings, clients, sales, branches, dataLoading, saveClient, deleteClient } = useWorkspace();
  const currency = settings?.currency || '₹';

  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Partial<Client> | null>(null);
  const [balanceDraft, setBalanceDraft] = useState('');
  const [contactError, setContactError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const openClientEditor = (client: Partial<Client>) => {
    setEditing(client);
    setContactError('');
    setBalanceDraft(client.id ? String(client.balance ?? 0) : '');
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.taxId || '').toLowerCase().includes(q)
    );
  }, [clients, search]);

  const outstandingByClient = useMemo(() => {
    const byClient = new Map<string, typeof sales>();
    for (const s of sales) {
      if (!s.clientId) continue;
      const list = byClient.get(s.clientId) ?? [];
      list.push(s);
      byClient.set(s.clientId, list);
    }
    const out = new Map<string, number>();
    for (const [id, list] of byClient) {
      out.set(id, calculateOutstandingBalance(list));
    }
    return out;
  }, [sales]);

  const clientBalance = (c: Client) =>
    roundCurrency((Number(c.balance) || 0) + (outstandingByClient.get(c.id) ?? 0));

  const totalBalance = useMemo(
    () => roundCurrency(clients.reduce((sum, c) => sum + clientBalance(c), 0)),
    [clients, outstandingByClient]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current) return;
    if (!editing?.name?.trim()) {
      onNotify('Customer name is required.', 'error');
      return;
    }
    const cleanPhone = (editing.phone || '').trim().replace(/\s+/g, '');
    const cleanEmail = (editing.email || '').trim().toLowerCase();
    if (!cleanPhone && !cleanEmail) {
      const msg = 'Please enter either a phone number or an email address.';
      setContactError(msg);
      onNotify(msg, 'error');
      return;
    }
    setContactError('');
    if (cleanPhone) {
      const dupPhone = clients.find(
        (c) => c.id !== editing.id && (c.phone || '').trim().replace(/\s+/g, '') === cleanPhone
      );
      if (dupPhone) {
        onNotify(`Phone number already exists for customer "${dupPhone.name}".`, 'error');
        return;
      }
    }
    if (cleanEmail) {
      const dupEmail = clients.find(
        (c) => c.id !== editing.id && (c.email || '').trim().toLowerCase() === cleanEmail
      );
      if (dupEmail) {
        onNotify(`Email already exists for customer "${dupEmail.name}".`, 'error');
        return;
      }
    }
    const parsedBalance = parseDraftNumber(balanceDraft.trim() || '0', { decimals: 2 });
    if (parsedBalance === null) {
      onNotify('Enter a valid customer balance amount.', 'error');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await saveClient({ ...editing, balance: parsedBalance });
      onNotify(editing.id ? 'Customer updated.' : 'Customer added.', 'success');
      setEditing(null);
      setContactError('');
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to save customer.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await deleteClient(deleteTarget.id);
      onNotify('Customer deleted.', 'success');
      setDeleteTarget(null);
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to delete customer.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleExport = () => {
    if (!filtered.length) return;
    exportRowsToCsv(
      filtered.map((c) => {
        const opening = Number(c.balance) || 0;
        const unpaid = outstandingByClient.get(c.id) ?? 0;
        return {
          Name: c.name,
          Email: c.email || '',
          Phone: c.phone || '',
          TaxID: c.taxId || '',
          Address: c.address || '',
          OpeningBalance: opening,
          UnpaidInvoices: unpaid,
          Balance: roundCurrency(opening + unpaid),
        };
      }),
      'billvuz-customers.csv'
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers"
        description="Manage customer contact records, GSTIN details, and account balances."
        actions={
          <>
            <button type="button" onClick={handleExport} disabled={!filtered.length} className={secondaryBtnClass}>
              <Download size={15} />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => openClientEditor({ name: '', email: '', phone: '', address: '', taxId: '', balance: 0 })}
              className={primaryBtnClass}
            >
              <Plus size={16} />
              <span>Add Customer</span>
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <StatTile label="Total Customers" value={String(clients.length)} />
        <StatTile
          label="Total Receivable Balance"
          value={formatCurrency(totalBalance, currency)}
          tone={totalBalance > 0 ? 'warning' : 'default'}
        />
      </div>

      <div className="relative max-w-md">
        <Search size={16} strokeWidth={1.75} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, phone, email, or GSTIN..."
          className={`${inputClass} pl-9`}
        />
      </div>

      {dataLoading ? (
        <TableSkeleton rows={5} cols={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title={clients.length === 0 ? 'No customers added yet' : 'No matching customers'}
          description="Save repeat customers to speed up invoicing and print their tax details automatically."
          actionLabel={clients.length === 0 ? 'Add First Customer' : undefined}
          onAction={clients.length === 0 ? () => openClientEditor({ name: '', balance: 0 }) : undefined}
        />
      ) : (
        <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card overflow-hidden">
          <div className="md:hidden divide-y divide-[#EEF2F6]">
            {filtered.map((c) => (
              <div key={`m-${c.id}`} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[#0F172A] truncate">{c.name}</p>
                    <p className="text-[12px] text-[#475569] truncate">
                      {c.phone || c.email || 'No contact info'}
                    </p>
                    {c.email && c.phone && (
                      <p className="text-[11.5px] text-[#64748B] truncate">{c.email}</p>
                    )}
                    {c.taxId && (
                      <p className="text-[11.5px] text-[#64748B] font-mono mt-0.5">GSTIN: {c.taxId}</p>
                    )}
                    {c.address && (
                      <p className="text-[11.5px] text-[#64748B] line-clamp-2 mt-0.5">{c.address}</p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#94A3B8] block">
                      Balance
                    </span>
                    <span className="text-[14px] font-bold text-[#0F172A] tabular-nums">
                      {formatCurrency(clientBalance(c), currency)}
                    </span>
                    {(outstandingByClient.get(c.id) ?? 0) > 0 && (
                      <span className="block text-[10.5px] text-[#64748B] tabular-nums mt-0.5">
                        Opening {formatCurrency(Number(c.balance) || 0, currency)} · Unpaid {formatCurrency(outstandingByClient.get(c.id) ?? 0, currency)}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openClientEditor(c)}
                    className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-[12px] font-semibold text-[#2563EB] bg-[#EFF6FF] border border-[#BFDBFE] active:bg-[#DBEAFE]"
                  >
                    <Pencil size={13} strokeWidth={1.85} />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(c)}
                    className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-[12px] font-semibold text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] active:bg-[#FEE2E2] ml-auto"
                  >
                    <Trash2 size={13} strokeWidth={1.85} />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-[#EEF2F6] bg-[#F8FAFC] text-left">
                  <th className="table-header-cell py-3 px-5">Customer</th>
                  <th className="table-header-cell py-3 px-4">Contact</th>
                  <th className="table-header-cell py-3 px-4">Tax ID / GSTIN</th>
                  <th className="table-header-cell py-3 px-4 text-right">Balance</th>
                  <th className="table-header-cell py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-[#0F172A]">{c.name}</p>
                      {c.address && <p className="text-xs text-[#475569] truncate max-w-xs">{c.address}</p>}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-[#0F172A]">{c.phone || '—'}</p>
                      {c.email && <p className="text-xs text-[#475569]">{c.email}</p>}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#475569] tabular-nums">
                      {c.taxId || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums font-medium text-[#0F172A]">
                      <div>{formatCurrency(clientBalance(c), currency)}</div>
                      {(outstandingByClient.get(c.id) ?? 0) > 0 && (
                        <div className="text-[11px] font-normal text-[#64748B]">
                          Opening {formatCurrency(Number(c.balance) || 0, currency)} · Unpaid bills {formatCurrency(outstandingByClient.get(c.id) ?? 0, currency)}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openClientEditor(c)}
                          className="p-1.5 text-[#94A3B8] hover:text-[#2563EB] hover:bg-[#EFF6FF] rounded-[8px] transition-colors"
                          title="Edit customer"
                        >
                          <Pencil size={15} strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(c)}
                          className="p-1.5 text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-[8px] transition-colors"
                          title="Delete customer"
                        >
                          <Trash2 size={15} strokeWidth={1.75} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        onClose={() => {
          setEditing(null);
          setContactError('');
        }}
        title={editing?.id ? 'Edit Customer' : 'Add Customer'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className={labelClass}>Customer Name *</label>
            <input
              type="text"
              required
              value={editing?.name || ''}
              onChange={(e) => setEditing((p) => ({ ...p, name: e.target.value }))}
              placeholder="e.g. Aarav Traders"
              className={inputClass}
            />
          </div>
          <div className="space-y-1.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>
                  Phone {!(editing?.email || '').trim() ? '*' : '(optional)'}
                </label>
                <input
                  type="text"
                  aria-required={!(editing?.email || '').trim()}
                  value={editing?.phone || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEditing((p) => ({ ...p, phone: val }));
                    if (val.trim() || (editing?.email || '').trim()) setContactError('');
                  }}
                  placeholder="e.g. 9876543210"
                  className={`${inputClass} ${contactError ? 'border-[#DC2626] focus:border-[#DC2626]' : ''}`}
                />
              </div>
              <div>
                <label className={labelClass}>
                  Email {!(editing?.phone || '').trim() ? '*' : '(optional)'}
                </label>
                <input
                  type="email"
                  aria-required={!(editing?.phone || '').trim()}
                  value={editing?.email || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEditing((p) => ({ ...p, email: val }));
                    if (val.trim() || (editing?.phone || '').trim()) setContactError('');
                  }}
                  placeholder="e.g. name@example.com"
                  className={`${inputClass} ${contactError ? 'border-[#DC2626] focus:border-[#DC2626]' : ''}`}
                />
              </div>
            </div>
            {contactError ? (
              <p className="text-[12px] font-medium text-[#DC2626]">{contactError}</p>
            ) : (
              <p className="text-[11.5px] text-[#64748B]">
                Enter either a phone number or an email address (the other is optional).
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Tax ID / GSTIN (optional)</label>
              <input
                type="text"
                value={editing?.taxId || ''}
                onChange={(e) => setEditing((p) => ({ ...p, taxId: e.target.value }))}
                placeholder="e.g. 32ABCDE1234F1Z5"
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className={labelClass}>Opening Balance ({currency}) (optional)</label>
              <input
                type="number"
                step="0.01"
                value={balanceDraft}
                onChange={(e) => setBalanceDraft(e.target.value)}
                placeholder="0"
                className={`${inputClass} font-mono`}
              />
              <p className="text-[11px] text-[#64748B] mt-1">
                Starting amount only; unpaid invoices are added automatically.
              </p>
            </div>
          </div>
          {branches.length > 0 && (
            <div>
              <label className={labelClass}>Branch (optional)</label>
              <select
                value={editing?.branchId || ''}
                onChange={(e) => setEditing((p) => ({ ...p, branchId: e.target.value }))}
                className={selectClass}
              >
                <option value="">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className={labelClass}>Billing Address (optional)</label>
            <textarea
              rows={2}
              value={editing?.address || ''}
              onChange={(e) => setEditing((p) => ({ ...p, address: e.target.value }))}
              placeholder="Street, city, PIN code"
              className={textareaClass}
            />
          </div>
          <div className="sticky bottom-0 bg-white flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 pb-1 border-t border-[#E5E7EB]">
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setContactError('');
              }}
              className={`${secondaryBtnClass} w-full sm:w-auto justify-center`}
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className={`${primaryBtnClass} w-full sm:w-auto justify-center`}>
              {saving ? 'Saving...' : 'Save Customer'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete customer?"
        message={`Remove "${deleteTarget?.name}" from your customer directory? Existing invoices remain intact.`}
        loading={saving}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}

export function SuppliersView({ onNotify }: NotifyProps) {
  const { settings, suppliers, dataLoading, saveSupplier, deleteSupplier } = useWorkspace();
  const currency = settings?.currency || '₹';

  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Partial<Supplier> | null>(null);
  const [balanceDraft, setBalanceDraft] = useState('0');
  const [deleteTarget, setDeleteTarget] = useState<Supplier | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const openSupplierEditor = (supplier: Partial<Supplier>) => {
    setEditing(supplier);
    setBalanceDraft(String(supplier.balance ?? 0));
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.contactPerson || '').toLowerCase().includes(q) ||
        (s.phone || '').toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q)
    );
  }, [suppliers, search]);

  const totalPayable = useMemo(
    () => roundCurrency(suppliers.reduce((sum, s) => sum + (Number(s.balance) || 0), 0)),
    [suppliers]
  );

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current) return;
    if (!editing?.name?.trim()) {
      onNotify('Supplier name is required.', 'error');
      return;
    }
    const cleanPhone = (editing.phone || '').trim().replace(/\s+/g, '');
    const cleanEmail = (editing.email || '').trim().toLowerCase();
    if (cleanPhone) {
      const dupPhone = suppliers.find(
        (s) => s.id !== editing.id && (s.phone || '').trim().replace(/\s+/g, '') === cleanPhone
      );
      if (dupPhone) {
        onNotify(`Phone number already exists for supplier "${dupPhone.name}".`, 'error');
        return;
      }
    }
    if (cleanEmail) {
      const dupEmail = suppliers.find(
        (s) => s.id !== editing.id && (s.email || '').trim().toLowerCase() === cleanEmail
      );
      if (dupEmail) {
        onNotify(`Email already exists for supplier "${dupEmail.name}".`, 'error');
        return;
      }
    }
    const parsedBalance = parseDraftNumber(balanceDraft || '0', { decimals: 2 });
    if (parsedBalance === null) {
      onNotify('Enter a valid supplier balance amount.', 'error');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await saveSupplier({ ...editing, balance: parsedBalance });
      onNotify(editing.id ? 'Supplier updated.' : 'Supplier added.', 'success');
      setEditing(null);
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to save supplier.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await deleteSupplier(deleteTarget.id);
      onNotify('Supplier deleted.', 'success');
      setDeleteTarget(null);
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to delete supplier.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleExport = () => {
    if (!filtered.length) return;
    exportRowsToCsv(
      filtered.map((s) => ({
        Name: s.name,
        ContactPerson: s.contactPerson || '',
        Email: s.email || '',
        Phone: s.phone || '',
        TaxID: s.taxId || '',
        Balance: Number(s.balance) || 0,
      })),
      'billvuz-suppliers.csv'
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Suppliers"
        description="Maintain vendor contacts, tax IDs, and outstanding payables."
        actions={
          <>
            <button type="button" onClick={handleExport} disabled={!filtered.length} className={secondaryBtnClass}>
              <Download size={15} />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={() => openSupplierEditor({ name: '', contactPerson: '', email: '', phone: '', address: '', taxId: '', balance: 0 })}
              className={primaryBtnClass}
            >
              <Plus size={16} />
              <span>Add Supplier</span>
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <StatTile label="Total Suppliers" value={String(suppliers.length)} />
        <StatTile label="Outstanding Payable" value={formatCurrency(totalPayable, currency)} tone={totalPayable > 0 ? 'warning' : 'default'} />
      </div>

      <div className="relative max-w-md">
        <Search size={16} strokeWidth={1.75} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search supplier or contact person..."
          className={`${inputClass} pl-9`}
        />
      </div>

      {dataLoading ? (
        <TableSkeleton rows={5} cols={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Building2}
          title={suppliers.length === 0 ? 'No suppliers added yet' : 'No matching suppliers'}
          description="Keep your vendors organized for fast purchase ordering and restocking."
          actionLabel={suppliers.length === 0 ? 'Add First Supplier' : undefined}
          onAction={suppliers.length === 0 ? () => openSupplierEditor({ name: '', balance: 0 }) : undefined}
        />
      ) : (
        <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card overflow-hidden">
          <div className="md:hidden divide-y divide-[#EEF2F6]">
            {filtered.map((s) => (
              <div key={`m-${s.id}`} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[#0F172A] truncate">{s.name}</p>
                    {s.contactPerson && (
                      <p className="text-[12px] text-[#475569] truncate">{s.contactPerson}</p>
                    )}
                    <p className="text-[12px] text-[#64748B] truncate mt-0.5">
                      {s.phone || s.email || 'No contact info'}
                    </p>
                    {s.taxId && (
                      <p className="text-[11.5px] text-[#64748B] font-mono mt-0.5">Tax ID: {s.taxId}</p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#94A3B8] block">
                      Payable
                    </span>
                    <span className="text-[14px] font-bold text-[#0F172A] tabular-nums">
                      {formatCurrency(s.balance || 0, currency)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openSupplierEditor(s)}
                    className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-[12px] font-semibold text-[#2563EB] bg-[#EFF6FF] border border-[#BFDBFE] active:bg-[#DBEAFE]"
                  >
                    <Pencil size={13} strokeWidth={1.85} />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(s)}
                    className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-[12px] font-semibold text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] active:bg-[#FEE2E2] ml-auto"
                  >
                    <Trash2 size={13} strokeWidth={1.85} />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-[#EEF2F6] bg-[#F8FAFC] text-left">
                  <th className="table-header-cell py-3 px-5">Supplier</th>
                  <th className="table-header-cell py-3 px-4">Contact</th>
                  <th className="table-header-cell py-3 px-4">Tax ID</th>
                  <th className="table-header-cell py-3 px-4 text-right">Balance</th>
                  <th className="table-header-cell py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-[#0F172A]">{s.name}</p>
                      {s.contactPerson && <p className="text-xs text-[#475569]">{s.contactPerson}</p>}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-[#0F172A]">{s.phone || '—'}</p>
                      {s.email && <p className="text-xs text-[#475569]">{s.email}</p>}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#475569] tabular-nums">{s.taxId || '—'}</td>
                    <td className="py-3.5 px-4 text-right tabular-nums font-medium text-[#0F172A]">
                      {formatCurrency(s.balance || 0, currency)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openSupplierEditor(s)}
                          className="p-1.5 text-[#94A3B8] hover:text-[#2563EB] hover:bg-[#EFF6FF] rounded-[8px] transition-colors"
                        >
                          <Pencil size={15} strokeWidth={1.75} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(s)}
                          className="p-1.5 text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-[8px] transition-colors"
                        >
                          <Trash2 size={15} strokeWidth={1.75} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.id ? 'Edit Supplier' : 'Add Supplier'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Supplier Name *</label>
              <input
                type="text"
                required
                value={editing?.name || ''}
                onChange={(e) => setEditing((p) => ({ ...p, name: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Contact Person</label>
              <input
                type="text"
                value={editing?.contactPerson || ''}
                onChange={(e) => setEditing((p) => ({ ...p, contactPerson: e.target.value }))}
                className={inputClass}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Phone</label>
              <input
                type="text"
                value={editing?.phone || ''}
                onChange={(e) => setEditing((p) => ({ ...p, phone: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Email</label>
              <input
                type="email"
                value={editing?.email || ''}
                onChange={(e) => setEditing((p) => ({ ...p, email: e.target.value }))}
                className={inputClass}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Tax ID / GSTIN</label>
              <input
                type="text"
                value={editing?.taxId || ''}
                onChange={(e) => setEditing((p) => ({ ...p, taxId: e.target.value }))}
                className={`${inputClass} font-mono`}
              />
            </div>
            <div>
              <label className={labelClass}>Payable Balance ({currency})</label>
              <input
                type="number"
                step="0.01"
                value={balanceDraft}
                onChange={(e) => setBalanceDraft(e.target.value)}
                onBlur={() => {
                  if (balanceDraft.trim() === '') setBalanceDraft('0');
                }}
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>
          <div>
            <label className={labelClass}>Address</label>
            <textarea
              rows={2}
              value={editing?.address || ''}
              onChange={(e) => setEditing((p) => ({ ...p, address: e.target.value }))}
              className={textareaClass}
            />
          </div>
          <div className="sticky bottom-0 bg-white flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 pb-1 border-t border-[#E5E7EB]">
            <button type="button" onClick={() => setEditing(null)} className={`${secondaryBtnClass} w-full sm:w-auto justify-center`}>Cancel</button>
            <button type="submit" disabled={saving} className={`${primaryBtnClass} w-full sm:w-auto justify-center`}>
              {saving ? 'Saving...' : 'Save Supplier'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete supplier?"
        message={`Remove "${deleteTarget?.name}" from your supplier list?`}
        loading={saving}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}

export function WarehousesView({ onNotify }: NotifyProps) {
  const { warehouses, products, dataLoading, saveWarehouse, deleteWarehouse } = useWorkspace();
  const [editing, setEditing] = useState<Partial<Warehouse> | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Warehouse | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const productCounts = useMemo(() => {
    const map: Record<string, number> = {};
    products.forEach((p) => {
      if (p.warehouseId) map[p.warehouseId] = (map[p.warehouseId] || 0) + 1;
    });
    return map;
  }, [products]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current) return;
    if (!editing?.name?.trim() || !editing?.location?.trim()) {
      onNotify('Warehouse name and location are required.', 'error');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await saveWarehouse(editing);
      onNotify(editing.id ? 'Warehouse updated.' : 'Warehouse added.', 'success');
      setEditing(null);
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to save warehouse.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await deleteWarehouse(deleteTarget.id);
      onNotify('Warehouse deleted.', 'success');
      setDeleteTarget(null);
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to delete warehouse.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Warehouses"
        description="Manage stock storage locations and assign inventory SKUs."
        actions={
          <button
            type="button"
            onClick={() => setEditing({ name: '', location: '', manager: '', capacity: '', status: 'active' })}
            className={primaryBtnClass}
          >
            <Plus size={16} />
            <span>Add Warehouse</span>
          </button>
        }
      />

      {dataLoading ? (
        <TableSkeleton rows={4} cols={5} />
      ) : warehouses.length === 0 ? (
        <EmptyState
          icon={WarehouseIcon}
          title="No warehouses configured"
          description="Add your storage godowns or stock rooms to track purchase deliveries and inventory."
          actionLabel="Add First Warehouse"
          onAction={() => setEditing({ name: '', location: '', status: 'active' })}
        />
      ) : (
        <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card overflow-hidden">
          <div className="md:hidden divide-y divide-[#EEF2F6]">
            {warehouses.map((w) => (
              <div key={`m-${w.id}`} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[14px] font-semibold text-[#0F172A] truncate">{w.name}</span>
                      <StatusText status={w.status} />
                    </div>
                    <p className="text-[12px] text-[#475569] mt-0.5">{w.location}</p>
                    <p className="text-[11.5px] text-[#64748B] mt-0.5">
                      Manager: {w.manager || '—'} · {productCounts[w.id] || 0} SKUs
                      {w.capacity ? ` · ${w.capacity}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditing(w)}
                    className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-[12px] font-semibold text-[#2563EB] bg-[#EFF6FF] border border-[#BFDBFE] active:bg-[#DBEAFE]"
                  >
                    <Pencil size={13} strokeWidth={1.85} />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(w)}
                    className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-[12px] font-semibold text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] active:bg-[#FEE2E2] ml-auto"
                  >
                    <Trash2 size={13} strokeWidth={1.85} />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-[#EEF2F6] bg-[#F8FAFC] text-left">
                  <th className="table-header-cell py-3 px-5">Warehouse</th>
                  <th className="table-header-cell py-3 px-4">Location</th>
                  <th className="table-header-cell py-3 px-4">Manager</th>
                  <th className="table-header-cell py-3 px-4 text-right">Assigned SKUs</th>
                  <th className="table-header-cell py-3 px-4">Status</th>
                  <th className="table-header-cell py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {warehouses.map((w) => (
                  <tr key={w.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3.5 px-4 font-medium text-[#0F172A]">
                      {w.name}
                      {w.capacity && <span className="block text-xs text-[#475569] font-normal">{w.capacity}</span>}
                    </td>
                    <td className="py-3.5 px-4 text-[#475569]">{w.location}</td>
                    <td className="py-3.5 px-4 text-[#475569]">{w.manager || '—'}</td>
                    <td className="py-3.5 px-4 text-right tabular-nums text-[#0F172A]">
                      {productCounts[w.id] || 0}
                    </td>
                    <td className="py-3.5 px-4"><StatusText status={w.status} /></td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => setEditing(w)} className="p-1.5 text-[#94A3B8] hover:text-[#2563EB] hover:bg-[#EFF6FF] rounded-[8px] transition-colors">
                          <Pencil size={15} strokeWidth={1.75} />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(w)} className="p-1.5 text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-[8px] transition-colors">
                          <Trash2 size={15} strokeWidth={1.75} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.id ? 'Edit Warehouse' : 'Add Warehouse'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className={labelClass}>Warehouse Name *</label>
            <input type="text" required value={editing?.name || ''} onChange={(e) => setEditing((p) => ({ ...p, name: e.target.value }))} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Location / Address *</label>
            <input type="text" required value={editing?.location || ''} onChange={(e) => setEditing((p) => ({ ...p, location: e.target.value }))} className={inputClass} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Manager</label>
              <input type="text" value={editing?.manager || ''} onChange={(e) => setEditing((p) => ({ ...p, manager: e.target.value }))} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Capacity</label>
              <input type="text" value={editing?.capacity || ''} onChange={(e) => setEditing((p) => ({ ...p, capacity: e.target.value }))} placeholder="e.g. 5,000 sq ft" className={inputClass} />
            </div>
          </div>
          <div>
            <label className={labelClass}>Status</label>
            <select value={editing?.status || 'active'} onChange={(e) => setEditing((p) => ({ ...p, status: e.target.value as EntityStatus }))} className={selectClass}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
          <div className="sticky bottom-0 bg-white flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 pb-1 border-t border-[#E5E7EB]">
            <button type="button" onClick={() => setEditing(null)} className={`${secondaryBtnClass} w-full sm:w-auto justify-center`}>Cancel</button>
            <button type="submit" disabled={saving} className={`${primaryBtnClass} w-full sm:w-auto justify-center`}>{saving ? 'Saving...' : 'Save Warehouse'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete warehouse?"
        message={`Remove "${deleteTarget?.name}" from your workspace?`}
        loading={saving}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}

export function BranchesView({ onNotify }: NotifyProps) {
  const { branches, staff, dataLoading, saveBranch, deleteBranch } = useWorkspace();
  const [editing, setEditing] = useState<Partial<Branch> | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Branch | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const staffCounts = useMemo(() => {
    const map: Record<string, number> = {};
    staff.forEach((s) => {
      if (s.branchId) map[s.branchId] = (map[s.branchId] || 0) + 1;
    });
    return map;
  }, [staff]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current) return;
    if (!editing?.name?.trim() || !editing?.address?.trim()) {
      onNotify('Branch name and address are required.', 'error');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await saveBranch(editing);
      onNotify(editing.id ? 'Branch updated.' : 'Branch added.', 'success');
      setEditing(null);
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to save branch.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await deleteBranch(deleteTarget.id);
      onNotify('Branch deleted.', 'success');
      setDeleteTarget(null);
    } catch (err) {
      onNotify(getUserFriendlyError(err, 'Failed to delete branch.'), 'error');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Branches"
        description="Operate multiple store outlets and assign team members per branch."
        actions={
          <button
            type="button"
            onClick={() => setEditing({ name: '', address: '', phone: '', manager: '', status: 'active' })}
            className={primaryBtnClass}
          >
            <Plus size={16} />
            <span>Add Branch</span>
          </button>
        }
      />

      {dataLoading ? (
        <TableSkeleton rows={4} cols={5} />
      ) : branches.length === 0 ? (
        <EmptyState
          icon={GitBranch}
          title="No branches added yet"
          description="Set up retail outlets or regional offices to organize staff and sales."
          actionLabel="Add First Branch"
          onAction={() => setEditing({ name: '', address: '', status: 'active' })}
        />
      ) : (
        <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card overflow-hidden">
          <div className="md:hidden divide-y divide-[#EEF2F6]">
            {branches.map((b) => (
              <div key={`m-${b.id}`} className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[14px] font-semibold text-[#0F172A] truncate">{b.name}</span>
                      <StatusText status={b.status} />
                    </div>
                    <p className="text-[12px] text-[#475569] mt-0.5">{b.address}</p>
                    <p className="text-[11.5px] text-[#64748B] mt-0.5">
                      Manager: {b.manager || '—'} · {staffCounts[b.id] || 0} staff
                      {b.phone ? ` · ${b.phone}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditing(b)}
                    className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-[12px] font-semibold text-[#2563EB] bg-[#EFF6FF] border border-[#BFDBFE] active:bg-[#DBEAFE]"
                  >
                    <Pencil size={13} strokeWidth={1.85} />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(b)}
                    className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-[12px] font-semibold text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] active:bg-[#FEE2E2] ml-auto"
                  >
                    <Trash2 size={13} strokeWidth={1.85} />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-[#EEF2F6] bg-[#F8FAFC] text-left">
                  <th className="table-header-cell py-3 px-5">Branch</th>
                  <th className="table-header-cell py-3 px-4">Address</th>
                  <th className="table-header-cell py-3 px-4">Manager</th>
                  <th className="table-header-cell py-3 px-4 text-right">Staff</th>
                  <th className="table-header-cell py-3 px-4">Status</th>
                  <th className="table-header-cell py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {branches.map((b) => (
                  <tr key={b.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3.5 px-4 font-medium text-[#0F172A]">
                      {b.name}
                      {b.phone && <span className="block text-xs text-[#475569] font-normal">{b.phone}</span>}
                    </td>
                    <td className="py-3.5 px-4 text-[#475569]">{b.address}</td>
                    <td className="py-3.5 px-4 text-[#475569]">{b.manager || '—'}</td>
                    <td className="py-3.5 px-4 text-right tabular-nums text-[#0F172A]">
                      {staffCounts[b.id] || 0}
                    </td>
                    <td className="py-3.5 px-4"><StatusText status={b.status} /></td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button type="button" onClick={() => setEditing(b)} className="p-1.5 text-[#94A3B8] hover:text-[#2563EB] hover:bg-[#EFF6FF] rounded-[8px] transition-colors">
                          <Pencil size={15} strokeWidth={1.75} />
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(b)} className="p-1.5 text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-[8px] transition-colors">
                          <Trash2 size={15} strokeWidth={1.75} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={editing?.id ? 'Edit Branch' : 'Add Branch'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className={labelClass}>Branch Name *</label>
            <input type="text" required value={editing?.name || ''} onChange={(e) => setEditing((p) => ({ ...p, name: e.target.value }))} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Address *</label>
            <textarea rows={2} required value={editing?.address || ''} onChange={(e) => setEditing((p) => ({ ...p, address: e.target.value }))} className={textareaClass} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Phone</label>
              <input type="text" value={editing?.phone || ''} onChange={(e) => setEditing((p) => ({ ...p, phone: e.target.value }))} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Manager</label>
              <input type="text" value={editing?.manager || ''} onChange={(e) => setEditing((p) => ({ ...p, manager: e.target.value }))} className={inputClass} />
            </div>
          </div>
          <div>
            <label className={labelClass}>Status</label>
            <select value={editing?.status || 'active'} onChange={(e) => setEditing((p) => ({ ...p, status: e.target.value as EntityStatus }))} className={selectClass}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
          <div className="sticky bottom-0 bg-white flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 pb-1 border-t border-[#E5E7EB]">
            <button type="button" onClick={() => setEditing(null)} className={`${secondaryBtnClass} w-full sm:w-auto justify-center`}>Cancel</button>
            <button type="submit" disabled={saving} className={`${primaryBtnClass} w-full sm:w-auto justify-center`}>{saving ? 'Saving...' : 'Save Branch'}</button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete branch?"
        message={`Remove "${deleteTarget?.name}" from your workspace?`}
        loading={saving}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
