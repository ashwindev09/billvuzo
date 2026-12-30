import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import {
  collection,
  doc,
  query,
  orderBy,
  limit,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  runTransaction,
  serverTimestamp,
  getDoc,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  isConnectivityError,
  isRateLimitError,
  logFirestoreError,
  testConnection,
} from '../lib/firebase';
import { generateDocumentNumber, roundCurrency } from '../lib/billing';
import {
  areProfitCollectionsReady,
  computeProfitRollup,
  computeWeightedPurchaseCost,
  formatLocalDateKey,
  formatLocalMonthKey,
} from '../lib/auditHelpers';
import { parseFirestoreDate } from '../utils/date';
import { useAuth } from './AuthContext';
import {
  AppConfig,
  BillActionLog,
  BillActionRole,
  BillActionType,
  Branch,
  BugSeverity,
  Category,
  Client,
  EntityStatus,
  Expense,
  LineItem,
  OperationType,
  PaymentMethod,
  PaymentStatus,
  Payroll,
  PayrollStatus,
  Product,
  Purchase,
  PurchaseStatus,
  RefundMethod,
  Sale,
  Staff,
  Supplier,
  SyncStatus,
  Warehouse,
  WorkspaceSettings,
} from '../types';
import {
  ALLOWED_REFUND_METHODS,
  buildRestockWantedMap,
  canCancelSale,
  canRefundSale,
  getBilledQtyByProduct,
  getRefundableAmount,
  getRefundedAmount,
  isFinalizedSaleStatus,
} from '../lib/billPermissions';
import {
  ALLOWED_PAYMENT_METHODS,
  ALLOWED_PAYMENT_STATUSES,
  ALLOWED_PURCHASE_STATUSES,
  buildLegacyUserProfileCleanupPatch,
  canCancelPurchaseStatus,
  clipStr,
  clipWithFallback,
  generateDocId,
  isValidDocId,
  isValidProductImageUrl,
  LIMITS,
  nonNegNum,
  sanitizePayrollStaffId,
  sanitizeProductImageUrl,
  shouldAdjustPurchaseStock,
} from '../lib/validation';

export const DEFAULT_SETTINGS = (uid: string, email = ''): WorkspaceSettings => ({
  ownerId: uid,
  businessName: '',
  businessEmail: email,
  businessPhone: '',
  businessAddress: '',
  businessTaxId: '',
  businessType: 'Retail',
  userName: '',
  userPhone: '',
  currency: '₹',
  taxRate: 18,
  invoicePrefix: 'INV',
  invoiceTheme: 'standard',
  enableGst: true,
  enableWarehouse: false,
  enableBranch: false,
  enableSuppliers: true,
  enableInvoicePopup: true,
  useBlueTheme: false,
  enableBillCancellation: true,
  enableBillRefunds: true,
  requireBillActionPin: false,
  setupComplete: false,
});

interface WorkspaceContextValue {
  settings: WorkspaceSettings | null;
  settingsLoading: boolean;
  appConfig: AppConfig | null;
  dataLoading: boolean;
  products: Product[];
  categories: Category[];
  clients: Client[];
  suppliers: Supplier[];
  sales: Sale[];
  purchases: Purchase[];
  warehouses: Warehouse[];
  branches: Branch[];
  staff: Staff[];
  payroll: Payroll[];
  expenses: Expense[];
  billActionLogs: BillActionLog[];
  isOnline: boolean;
  syncStatus: SyncStatus;
  retrySync: () => Promise<boolean>;
  saveSettings: (patch: Partial<WorkspaceSettings>) => Promise<void>;
  saveCategory: (data: { id?: string; name: string; description?: string }) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  saveProduct: (data: Partial<Product> & { id?: string }) => Promise<string>;
  deleteProduct: (id: string) => Promise<void>;
  saveClient: (data: Partial<Client> & { id?: string }) => Promise<string>;
  deleteClient: (id: string) => Promise<void>;
  saveSupplier: (data: Partial<Supplier> & { id?: string }) => Promise<string>;
  deleteSupplier: (id: string) => Promise<void>;
  completeSale: (payload: {
    clientId?: string;
    clientName?: string;
    items: LineItem[];
    subtotal: number;
    taxAmount: number;
    discount: number;
    total: number;
    paymentMethod: PaymentMethod;
    paymentStatus: PaymentStatus;
    branchId?: string;
    notes?: string;
  }) => Promise<Sale>;
  updateSale: (id: string, patch: Partial<Sale>) => Promise<void>;
  cancelOrRefundSale: (payload: {
    saleId: string;
    actionType: BillActionType;
    amount?: number;
    refundMethod?: RefundMethod;
    reason?: string;
    notes?: string;
    restockItems?: boolean;
    restockLines?: { productId: string; quantity: number }[];
    authorizedBy?: string;
    authorizedRole?: BillActionRole;
  }) => Promise<{ nextStatus: PaymentStatus; refundedAmount: number; restocked: boolean }>;
  deleteSale: (id: string) => Promise<void>;
  savePurchase: (payload: {
    supplierId?: string;
    supplierName?: string;
    items: LineItem[];
    total: number;
    status: PurchaseStatus;
    warehouseId?: string;
    notes?: string;
  }) => Promise<Purchase>;
  receivePurchase: (purchase: Purchase) => Promise<void>;
  cancelPurchase: (id: string) => Promise<void>;
  deletePurchase: (id: string) => Promise<void>;
  saveWarehouse: (data: Partial<Warehouse> & { id?: string }) => Promise<void>;
  deleteWarehouse: (id: string) => Promise<void>;
  saveBranch: (data: Partial<Branch> & { id?: string }) => Promise<void>;
  deleteBranch: (id: string) => Promise<void>;
  saveStaff: (data: Partial<Staff> & { id?: string }) => Promise<void>;
  deleteStaff: (id: string) => Promise<void>;
  savePayroll: (data: Partial<Payroll> & { id?: string }) => Promise<void>;
  deletePayroll: (id: string) => Promise<void>;
  saveExpense: (data: Partial<Expense> & { id?: string }) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  submitBugReport: (subject: string, description: string, severity: BugSeverity) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({
  children,
  pauseCollections = false,
}: {
  children: React.ReactNode;
  pauseCollections?: boolean;
}) {
  const { user, profile, authReady } = useAuth();
  const uid = user?.uid || null;
  const isVerified = Boolean(user?.emailVerified);
  const isPrimaryAdminEmail = Boolean(user?.isPrimaryAdminEmail);
  const isSuspended = Boolean(profile?.isSuspended && !user?.isAdmin && !isPrimaryAdminEmail);

  const [settings, setSettings] = useState<WorkspaceSettings | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [appConfig, setAppConfig] = useState<AppConfig | null>(null);
  const [dataLoading, setDataLoading] = useState(true);
  const [profitReady, setProfitReady] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [payroll, setPayroll] = useState<Payroll[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [billActionLogs, setBillActionLogs] = useState<BillActionLog[]>([]);
  const [browserOnline, setBrowserOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [backendReachable, setBackendReachable] = useState(true);
  const [reconnecting, setReconnecting] = useState(false);
  const [syncRetryTick, setSyncRetryTick] = useState(0);
  const serverAliveSeqRef = useRef(0);
  const retryAttemptRef = useRef(0);
  const retryInFlightRef = useRef(false);
  const hydratedUidRef = useRef<string | null>(null);

  const syncStatus: SyncStatus = !browserOnline
    ? 'offline'
    : reconnecting
      ? 'reconnecting'
      : !backendReachable
        ? 'offline'
        : 'online';
  const isOnline = syncStatus === 'online';

  const runConnectivityCheck = useCallback(async (forceRebind = false, silent = false): Promise<boolean> => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setBrowserOnline(false);
      setBackendReachable(false);
      setReconnecting(false);
      return false;
    }
    if (retryInFlightRef.current && silent) {
      return false;
    }
    retryInFlightRef.current = true;
    setBrowserOnline(true);
    if (!silent) {
      setReconnecting(true);
    }
    const seqBefore = serverAliveSeqRef.current;
    try {
      const probe = await testConnection();
      // If a live snapshot arrived while this probe was in flight, do not overwrite it.
      if (!probe.connected && serverAliveSeqRef.current !== seqBefore) {
        retryAttemptRef.current = 0;
        setBackendReachable(true);
        setReconnecting(false);
        return true;
      }
      if (probe.connected) {
        retryAttemptRef.current = 0;
        setBackendReachable(true);
        setReconnecting(false);
        if (forceRebind) {
          setSyncRetryTick((n) => n + 1);
        }
        return true;
      }
      retryAttemptRef.current += 1;
      setBackendReachable(false);
      // Stay silently in reconnecting mode for the first 3 failed probes; surface offline only on sustained outage.
      setReconnecting(retryAttemptRef.current < 3);
      return false;
    } finally {
      retryInFlightRef.current = false;
    }
  }, []);

  const retrySync = useCallback(async (): Promise<boolean> => {
    retryAttemptRef.current = 0;
    return runConnectivityCheck(true, false);
  }, [runConnectivityCheck]);

  useEffect(() => {
    const on = () => {
      retryAttemptRef.current = 0;
      setBrowserOnline(true);
      void runConnectivityCheck(true, true);
    };
    const off = () => {
      setBrowserOnline(false);
      setReconnecting(false);
    };
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, [runConnectivityCheck]);

  // Initial startup Firestore connectivity check (guarded so stale failures cannot override live snapshots)
  useEffect(() => {
    if (!authReady) return;
    let active = true;
    const seqBefore = serverAliveSeqRef.current;
    void testConnection().then((probe) => {
      if (!active) return;
      if (!probe.connected && serverAliveSeqRef.current !== seqBefore) return;
      if (probe.connected) {
        retryAttemptRef.current = 0;
        setBackendReachable(true);
        setReconnecting(false);
      } else {
        retryAttemptRef.current = Math.max(retryAttemptRef.current, 1);
        setBackendReachable(false);
        setReconnecting(typeof navigator === 'undefined' || navigator.onLine);
      }
    });
    return () => {
      active = false;
    };
  }, [authReady, uid]);

  // Automatic silent background reconnection with exponential backoff (5s -> 10s -> 20s -> 30s)
  useEffect(() => {
    if (!authReady || !browserOnline) return;
    if (backendReachable && !reconnecting) return;

    const delayMs = Math.min(30000, 5000 * Math.pow(2, Math.min(retryAttemptRef.current, 3)));
    const timer = window.setTimeout(() => {
      void runConnectivityCheck(true, true);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [authReady, browserOnline, backendReachable, reconnecting, runConnectivityCheck, syncRetryTick]);

  // Reset state cleanly on sign-out
  useEffect(() => {
    if (!authReady) return;
    if (!uid || !isVerified) {
      hydratedUidRef.current = null;
      setSettings(null);
      setSettingsLoading(false);
      setDataLoading(false);
      setProfitReady(false);
      setReconnecting(false);
      setProducts([]);
      setCategories([]);
      setClients([]);
      setSuppliers([]);
      setSales([]);
      setPurchases([]);
      setWarehouses([]);
      setBranches([]);
      setStaff([]);
      setPayroll([]);
      setExpenses([]);
      setBillActionLogs([]);
      return;
    }

    const isSameUserRebind = hydratedUidRef.current === uid;
    hydratedUidRef.current = uid;
    if (!isSameUserRebind) {
      setSettingsLoading(true);
      setDataLoading(true);
      setProfitReady(false);
    }

    const settingsPath = `workspaces/${uid}/settings`;
    const settingsRef = doc(db, settingsPath, 'main');

    const unsubs: (() => void)[] = [];
    let resolvedAnySnapshot = false;

    const markBackendAlive = () => {
      resolvedAnySnapshot = true;
      serverAliveSeqRef.current += 1;
      retryAttemptRef.current = 0;
      setBackendReachable(true);
      setReconnecting(false);
    };

    // Global config (optional single-doc announcement & maintenance flag)
    unsubs.push(
      onSnapshot(
        doc(db, 'appConfig', 'global'),
        (snap) => {
          if (!snap.metadata.fromCache) {
            markBackendAlive();
          }
          if (snap.exists()) {
            setAppConfig(snap.data() as AppConfig);
          } else {
            setAppConfig(null);
          }
        },
        (error) => {
          if (isConnectivityError(error)) {
            if (!resolvedAnySnapshot) {
              setBackendReachable(false);
              setReconnecting(typeof navigator === 'undefined' || navigator.onLine);
            }
            return;
          }
          if (isRateLimitError(error)) {
            console.warn('Rate limited reading appConfig/global');
          }
        }
      )
    );

    if (isPrimaryAdminEmail || isSuspended) {
      setSettings(null);
      setSettingsLoading(false);
      setDataLoading(false);
      setProducts([]);
      setCategories([]);
      setClients([]);
      setSuppliers([]);
      setSales([]);
      setPurchases([]);
      setWarehouses([]);
      setBranches([]);
      setStaff([]);
      setPayroll([]);
      setExpenses([]);
      setBillActionLogs([]);
      return () => {
        unsubs.forEach((fn) => fn());
      };
    }

    // Settings listener
    unsubs.push(
      onSnapshot(
        settingsRef,
        (snap) => {
          if (!snap.metadata.fromCache) {
            markBackendAlive();
          }
          if (snap.exists()) {
            setSettings({ id: snap.id, ...(snap.data() as WorkspaceSettings) });
          } else {
            setSettings(DEFAULT_SETTINGS(uid, user?.email));
          }
          setSettingsLoading(false);
        },
        (error) => {
          setSettingsLoading(false);
          if (isConnectivityError(error)) {
            setBackendReachable(false);
            setReconnecting(
              (typeof navigator === 'undefined' || navigator.onLine) && retryAttemptRef.current < 3
            );
            setSettings((prev) => prev || DEFAULT_SETTINGS(uid, user?.email));
            return;
          }
          if (isRateLimitError(error)) {
            console.warn('Rate limited reading workspace settings');
            setSettings((prev) => prev || DEFAULT_SETTINGS(uid, user?.email));
            return;
          }
          logFirestoreError(error, OperationType.GET, `${settingsPath}/main`);
        }
      )
    );

    // When an admin is inside the full-screen Admin Portal, skip attaching the 11 merchant
    // collection listeners so we don't open redundant long-polling streams.
    if (pauseCollections) {
      setDataLoading(false);
      return () => {
        unsubs.forEach((fn) => fn());
      };
    }

    const loaded = new Set<string>();
    const markLoaded = (key: string) => {
      loaded.add(key);
      if (loaded.size >= 4) {
        setDataLoading(false);
      }
      if (areProfitCollectionsReady(loaded)) {
        setProfitReady(true);
      }
    };

    const getSortMs = (val: unknown): number => {
      return parseFirestoreDate(val).getTime();
    };

    const bindCollection = <T extends { id: string }>(
      name: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      maxRows: number,
      orderField: string | null = 'createdAt'
    ) => {
      const colPath = `workspaces/${uid}/${name}`;
      const q = orderField
        ? query(
            collection(db, colPath),
            orderBy(orderField, 'desc'),
            limit(maxRows)
          )
        : query(collection(db, colPath), limit(maxRows));

      const unsub = onSnapshot(
        q,
        (snap) => {
          if (!snap.metadata.fromCache) {
            markBackendAlive();
          }
          const rows = snap.docs.map(
            (d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) } as T)
          );
          if (orderField) {
            rows.sort(
              (a, b) =>
                getSortMs((b as Record<string, unknown>)[orderField]) -
                getSortMs((a as Record<string, unknown>)[orderField])
            );
          }
          setter(rows);
          markLoaded(name);
        },
        (error) => {
          markLoaded(name);
          if (isConnectivityError(error)) {
            setBackendReachable(false);
            setReconnecting(
              (typeof navigator === 'undefined' || navigator.onLine) && retryAttemptRef.current < 3
            );
            return;
          }
          if (isRateLimitError(error)) {
            console.warn(`Rate limited on ${colPath}`);
            return;
          }
          logFirestoreError(error, OperationType.LIST, colPath);
        }
      );
      unsubs.push(unsub);
    };

    bindCollection<Product>('products', setProducts, 200);
    bindCollection<Category>('categories', setCategories, 100);
    bindCollection<Client>('clients', setClients, 200);
    bindCollection<Supplier>('suppliers', setSuppliers, 150);
    bindCollection<Sale>('sales', setSales, 200);
    bindCollection<Purchase>('purchases', setPurchases, 150);
    bindCollection<Warehouse>('warehouses', setWarehouses, 50);
    bindCollection<Branch>('branches', setBranches, 50);
    bindCollection<Staff>('staff', setStaff, 100);
    bindCollection<Payroll>('payroll', setPayroll, 150);
    bindCollection<Expense>('expenses', setExpenses, 200);
    bindCollection<BillActionLog>('billActionLogs', setBillActionLogs, 100);

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, uid, isVerified, isPrimaryAdminEmail, isSuspended, pauseCollections, user?.email, syncRetryTick]);

  const lastProfitSyncKeyRef = useRef<string>('');
  useEffect(() => {
    if (
      !authReady ||
      !uid ||
      !isVerified ||
      isPrimaryAdminEmail ||
      isSuspended ||
      pauseCollections ||
      !profitReady ||
      settingsLoading
    ) {
      return;
    }

    const { totalRevenue, totalExpenses, totalProfit } = computeProfitRollup(
      sales,
      expenses,
      payroll
    );
    const currency = clipStr(settings?.currency || '₹', LIMITS.currency) || '₹';

    const syncKey = `${uid}|${currency}|${totalRevenue}|${totalExpenses}|${totalProfit}`;
    if (lastProfitSyncKeyRef.current === syncKey) return;

    const timer = window.setTimeout(() => {
      lastProfitSyncKeyRef.current = syncKey;
      void updateDoc(doc(db, 'userProfiles', uid), {
        currency,
        totalRevenue,
        totalExpenses,
        totalProfit,
        ...buildLegacyUserProfileCleanupPatch(() => deleteField()),
        updatedAt: serverTimestamp(),
      }).catch(() => {
        // Non-blocking summary sync; reset key so a future change can retry
        if (lastProfitSyncKeyRef.current === syncKey) {
          lastProfitSyncKeyRef.current = '';
        }
      });
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [
    authReady,
    uid,
    isVerified,
    isPrimaryAdminEmail,
    isSuspended,
    pauseCollections,
    profitReady,
    settingsLoading,
    settings?.currency,
    sales,
    expenses,
    payroll,
  ]);

  const requireUid = useCallback((): string => {
    if (!uid || !isVerified) {
      throw new Error('Please sign in with a verified email to save changes.');
    }
    if (isPrimaryAdminEmail) {
      throw new Error('The primary admin email account only has access to the Admin Portal.');
    }
    if (isSuspended) {
      throw new Error('This account is currently suspended and cannot save changes.');
    }
    return uid;
  }, [uid, isVerified, isPrimaryAdminEmail, isSuspended]);

  const saveSettings = useCallback(async (patch: Partial<WorkspaceSettings>) => {
    const ownerId = requireUid();
    const path = `workspaces/${ownerId}/settings/main`;
    try {
      const ref = doc(db, `workspaces/${ownerId}/settings`, 'main');
      const existingSnap = await getDoc(ref);
      const base = existingSnap.exists()
        ? (existingSnap.data() as WorkspaceSettings)
        : DEFAULT_SETTINGS(ownerId, user?.email);

      const cleanBusinessName = clipStr(patch.businessName ?? base.businessName, LIMITS.businessName);
      if (!cleanBusinessName) {
        throw new Error('Business name is required.');
      }

      const nextPinHash =
        patch.billActionPinHash !== undefined
          ? clipStr(patch.billActionPinHash, LIMITS.pinHash)
          : clipStr(base.billActionPinHash ?? '', LIMITS.pinHash);
      const nextPinSalt =
        patch.billActionPinSalt !== undefined
          ? clipStr(patch.billActionPinSalt, LIMITS.pinSalt)
          : clipStr(base.billActionPinSalt ?? '', LIMITS.pinSalt);

      const cleanPayload = {
        ownerId,
        businessName: cleanBusinessName,
        businessEmail: clipStr(patch.businessEmail ?? base.businessEmail ?? '', LIMITS.email),
        businessPhone: clipStr(patch.businessPhone ?? base.businessPhone ?? '', LIMITS.phone),
        businessAddress: clipStr(patch.businessAddress ?? base.businessAddress ?? '', LIMITS.address),
        businessTaxId: clipStr(patch.businessTaxId ?? base.businessTaxId ?? '', LIMITS.taxId),
        businessType: clipStr(patch.businessType ?? base.businessType ?? 'Retail', LIMITS.businessType),
        userName: clipStr(patch.userName ?? base.userName ?? '', LIMITS.displayName),
        userPhone: clipStr(patch.userPhone ?? base.userPhone ?? '', LIMITS.phone),
        currency: clipStr(patch.currency ?? base.currency ?? '₹', LIMITS.currency) || '₹',
        taxRate: Math.min(100, nonNegNum(patch.taxRate ?? base.taxRate ?? 18, 100)),
        invoicePrefix: clipStr(patch.invoicePrefix ?? base.invoicePrefix ?? 'INV', LIMITS.invoicePrefix) || 'INV',
        invoiceTheme: (patch.invoiceTheme ?? base.invoiceTheme ?? 'standard') === 'thermal' ? 'thermal' : 'standard',
        enableGst: Boolean(patch.enableGst ?? base.enableGst),
        enableWarehouse: Boolean(patch.enableWarehouse ?? base.enableWarehouse),
        enableBranch: Boolean(patch.enableBranch ?? base.enableBranch),
        enableSuppliers: Boolean(patch.enableSuppliers ?? base.enableSuppliers),
        enableInvoicePopup: Boolean(patch.enableInvoicePopup ?? base.enableInvoicePopup),
        useBlueTheme: Boolean(patch.useBlueTheme ?? base.useBlueTheme ?? false),
        enableBillCancellation: (patch.enableBillCancellation ?? base.enableBillCancellation) !== false,
        enableBillRefunds: (patch.enableBillRefunds ?? base.enableBillRefunds) !== false,
        requireBillActionPin: Boolean(
          (patch.requireBillActionPin ?? base.requireBillActionPin) && nextPinHash && nextPinSalt
        ),
        billActionPinHash: nextPinHash,
        billActionPinSalt: nextPinSalt,
        setupComplete: Boolean(patch.setupComplete ?? base.setupComplete),
        updatedAt: serverTimestamp(),
      };

      if (existingSnap.exists()) {
        await updateDoc(ref, cleanPayload);
      } else {
        await setDoc(ref, { ...cleanPayload, createdAt: serverTimestamp() });
      }

      // Keep userProfiles aligned with merchant profile/contact/address/currency summary
      try {
        const profileRef = doc(db, 'userProfiles', ownerId);
        const profileSnap = await getDoc(profileRef);
        if (profileSnap.exists()) {
          const profilePatch: Record<string, unknown> = {
            businessName: cleanBusinessName,
            phone: cleanPayload.businessPhone,
            address: cleanPayload.businessAddress,
            currency: cleanPayload.currency,
            ...buildLegacyUserProfileCleanupPatch(() => deleteField()),
            updatedAt: serverTimestamp(),
          };
          if (cleanPayload.userName) {
            profilePatch.displayName = cleanPayload.userName;
          }
          await updateDoc(profileRef, profilePatch);
        }
      } catch {
        // Non-blocking profile sync; workspace settings already saved
      }
    } catch (error) {
      if (error instanceof Error && !('code' in error)) throw error;
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }, [requireUid, user?.email]);

  const saveCategory = useCallback(async (data: { id?: string; name: string; description?: string }) => {
    const ownerId = requireUid();
    const id = data.id || generateDocId('cat');
    if (!isValidDocId(id)) throw new Error('Invalid category identifier.');
    const colPath = `workspaces/${ownerId}/categories`;
    try {
      const ref = doc(db, colPath, id);
      const cleanName = clipStr(data.name, LIMITS.categoryName);
      if (!cleanName) throw new Error('Category name is required.');
      const clean = {
        name: cleanName,
        description: clipStr(data.description ?? '', LIMITS.categoryDesc),
        updatedAt: serverTimestamp(),
      };
      if (data.id) {
        await updateDoc(ref, clean);
      } else {
        await setDoc(ref, { ownerId, ...clean, createdAt: serverTimestamp() });
      }
    } catch (error) {
      if (error instanceof Error && !('code' in error)) throw error;
      handleFirestoreError(error, data.id ? OperationType.UPDATE : OperationType.CREATE, `${colPath}/${id}`);
    }
  }, [requireUid]);

  const deleteCategory = useCallback(async (id: string) => {
    const ownerId = requireUid();
    if (!isValidDocId(id)) throw new Error('Invalid category identifier.');
    const path = `workspaces/${ownerId}/categories/${id}`;
    try {
      await deleteDoc(doc(db, `workspaces/${ownerId}/categories`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  }, [requireUid]);

  const saveProduct = useCallback(async (data: Partial<Product> & { id?: string }): Promise<string> => {
    const ownerId = requireUid();
    const id = data.id || generateDocId('prod');
    if (!isValidDocId(id)) throw new Error('Invalid product identifier.');
    const colPath = `workspaces/${ownerId}/products`;
    try {
      const ref = doc(db, colPath, id);
      const cleanName = clipStr(data.name, LIMITS.name);
      if (!cleanName) throw new Error('Product name is required.');
      const purchasePrice = Number(data.purchasePrice ?? 0);
      const sellingPrice = Number(data.sellingPrice ?? 0);
      const stockQuantity = Number(data.stockQuantity ?? 0);
      const minStockLevel = Number(data.minStockLevel ?? 5);
      if (!Number.isFinite(purchasePrice) || purchasePrice < 0) {
        throw new Error('Purchase cost must be a valid non-negative number.');
      }
      if (!Number.isFinite(sellingPrice) || sellingPrice < 0) {
        throw new Error('Selling price must be a valid non-negative number.');
      }
      if (!Number.isFinite(stockQuantity) || stockQuantity < 0) {
        throw new Error('Stock quantity cannot be negative.');
      }
      if (!Number.isFinite(minStockLevel) || minStockLevel < 0) {
        throw new Error('Low stock level cannot be negative.');
      }
      if (data.imageUrl !== undefined && !isValidProductImageUrl(data.imageUrl)) {
        throw new Error('Product image must be a compressed JPEG, PNG, or WebP under 90 KB.');
      }
      const clean = {
        name: cleanName,
        sku: clipWithFallback(data.sku, LIMITS.sku, generateDocumentNumber('SKU').slice(0, 18)),
        barcode: clipStr(data.barcode ?? '', LIMITS.barcode),
        description: clipStr(data.description ?? '', LIMITS.description),
        purchasePrice: roundCurrency(nonNegNum(purchasePrice)),
        costConfigured: Boolean(data.costConfigured),
        sellingPrice: roundCurrency(nonNegNum(sellingPrice)),
        unit: clipWithFallback(data.unit, LIMITS.unit, 'pcs'),
        stockQuantity: Math.min(LIMITS.maxStock, Math.round(nonNegNum(stockQuantity, LIMITS.maxStock) * 1000) / 1000),
        minStockLevel: Math.min(LIMITS.maxStock, Math.round(nonNegNum(minStockLevel, LIMITS.maxStock) * 1000) / 1000),
        trackStock: data.trackStock !== false,
        categoryId: clipStr(data.categoryId ?? '', LIMITS.id),
        warehouseId: clipStr(data.warehouseId ?? '', LIMITS.id),
        branchId: clipStr(data.branchId ?? '', LIMITS.id),
        imageUrl: sanitizeProductImageUrl(data.imageUrl),
        updatedAt: serverTimestamp(),
      };
      if (data.id) {
        await updateDoc(ref, clean);
      } else {
        await setDoc(ref, { ownerId, ...clean, createdAt: serverTimestamp() });
      }
      return id;
    } catch (error) {
      if (error instanceof Error && !('code' in error)) throw error;
      handleFirestoreError(error, data.id ? OperationType.UPDATE : OperationType.CREATE, `${colPath}/${id}`);
    }
  }, [requireUid]);

  const deleteProduct = useCallback(async (id: string) => {
    const ownerId = requireUid();
    if (!isValidDocId(id)) throw new Error('Invalid product identifier.');
    try {
      await deleteDoc(doc(db, `workspaces/${ownerId}/products`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `workspaces/${ownerId}/products/${id}`);
    }
  }, [requireUid]);

  const saveClient = useCallback(async (data: Partial<Client> & { id?: string }): Promise<string> => {
    const ownerId = requireUid();
    const id = data.id || generateDocId('cli');
    if (!isValidDocId(id)) throw new Error('Invalid customer identifier.');
    const colPath = `workspaces/${ownerId}/clients`;
    try {
      const ref = doc(db, colPath, id);
      const cleanName = clipStr(data.name, LIMITS.name);
      if (!cleanName) throw new Error('Customer name is required.');
      const clean = {
        name: cleanName,
        email: clipStr(data.email ?? '', LIMITS.email),
        phone: clipStr(data.phone ?? '', LIMITS.phone),
        address: clipStr(data.address ?? '', LIMITS.address),
        taxId: clipStr(data.taxId ?? '', LIMITS.taxId),
        branchId: clipStr(data.branchId ?? '', LIMITS.id),
        balance: roundCurrency(Number.isFinite(Number(data.balance)) ? Number(data.balance) : 0),
        updatedAt: serverTimestamp(),
      };
      if (data.id) {
        await updateDoc(ref, clean);
      } else {
        await setDoc(ref, { ownerId, ...clean, createdAt: serverTimestamp() });
      }
      return id;
    } catch (error) {
      if (error instanceof Error && !('code' in error)) throw error;
      handleFirestoreError(error, data.id ? OperationType.UPDATE : OperationType.CREATE, `${colPath}/${id}`);
    }
  }, [requireUid]);

  const deleteClient = useCallback(async (id: string) => {
    const ownerId = requireUid();
    if (!isValidDocId(id)) throw new Error('Invalid customer identifier.');
    try {
      await deleteDoc(doc(db, `workspaces/${ownerId}/clients`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `workspaces/${ownerId}/clients/${id}`);
    }
  }, [requireUid]);

  const saveSupplier = useCallback(async (data: Partial<Supplier> & { id?: string }): Promise<string> => {
    const ownerId = requireUid();
    const id = data.id || generateDocId('sup');
    if (!isValidDocId(id)) throw new Error('Invalid supplier identifier.');
    const colPath = `workspaces/${ownerId}/suppliers`;
    try {
      const ref = doc(db, colPath, id);
      const cleanName = clipStr(data.name, LIMITS.name);
      if (!cleanName) throw new Error('Supplier name is required.');
      const clean = {
        name: cleanName,
        contactPerson: clipStr(data.contactPerson ?? '', LIMITS.displayName),
        email: clipStr(data.email ?? '', LIMITS.email),
        phone: clipStr(data.phone ?? '', LIMITS.phone),
        address: clipStr(data.address ?? '', LIMITS.address),
        taxId: clipStr(data.taxId ?? '', LIMITS.taxId),
        balance: roundCurrency(Number.isFinite(Number(data.balance)) ? Number(data.balance) : 0),
        updatedAt: serverTimestamp(),
      };
      if (data.id) {
        await updateDoc(ref, clean);
      } else {
        await setDoc(ref, { ownerId, ...clean, createdAt: serverTimestamp() });
      }
      return id;
    } catch (error) {
      if (error instanceof Error && !('code' in error)) throw error;
      handleFirestoreError(error, data.id ? OperationType.UPDATE : OperationType.CREATE, `${colPath}/${id}`);
    }
  }, [requireUid]);

  const deleteSupplier = useCallback(async (id: string) => {
    const ownerId = requireUid();
    if (!isValidDocId(id)) throw new Error('Invalid supplier identifier.');
    try {
      await deleteDoc(doc(db, `workspaces/${ownerId}/suppliers`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `workspaces/${ownerId}/suppliers/${id}`);
    }
  }, [requireUid]);

  const completeSale = useCallback(async (payload: {
    clientId?: string;
    clientName?: string;
    items: LineItem[];
    subtotal: number;
    taxAmount: number;
    discount: number;
    total: number;
    paymentMethod: PaymentMethod;
    paymentStatus: PaymentStatus;
    branchId?: string;
    notes?: string;
  }): Promise<Sale> => {
    const ownerId = requireUid();
    const id = generateDocId('sale');
    const prefix = clipStr(settings?.invoicePrefix || 'INV', LIMITS.invoicePrefix) || 'INV';
    const invoiceNumber = clipStr(generateDocumentNumber(prefix), LIMITS.invoiceNumber);

    if (!Array.isArray(payload.items) || payload.items.length === 0) {
      throw new Error('Add at least one item before completing checkout.');
    }
    if (payload.items.length > LIMITS.maxLineItems) {
      throw new Error(`Maximum ${LIMITS.maxLineItems} line items allowed per invoice.`);
    }

    const boundedItems = payload.items.map((item, idx) => {
      const price = Number(item.price);
      const quantity = Number(item.quantity);
      if (!Number.isFinite(price) || price < 0) {
        throw new Error(`Item #${idx + 1} has an invalid price.`);
      }
      if (!Number.isFinite(quantity) || quantity <= 0) {
        throw new Error(`Item #${idx + 1} must have a quantity greater than 0.`);
      }
      return {
        productId: clipStr(item.productId, LIMITS.id),
        name: clipStr(item.name, LIMITS.name),
        sku: clipStr(item.sku, LIMITS.sku),
        unit: clipWithFallback(item.unit, LIMITS.unit, 'pcs'),
        price: roundCurrency(nonNegNum(price)),
        quantity: Math.round(nonNegNum(quantity, LIMITS.maxStock) * 1000) / 1000,
      };
    });

    const safePaymentMethod: PaymentMethod = (ALLOWED_PAYMENT_METHODS as readonly string[]).includes(payload.paymentMethod)
      ? payload.paymentMethod
      : 'cash';
    const safePaymentStatus: PaymentStatus = (ALLOWED_PAYMENT_STATUSES as readonly string[]).includes(payload.paymentStatus)
      ? payload.paymentStatus
      : 'paid';

    const saleBase = {
      ownerId,
      invoiceNumber,
      clientId: clipStr(payload.clientId ?? '', LIMITS.id),
      clientName: clipWithFallback(payload.clientName, LIMITS.name, 'Walk-in Customer'),
      subtotal: roundCurrency(nonNegNum(payload.subtotal)),
      taxAmount: roundCurrency(nonNegNum(payload.taxAmount)),
      discount: roundCurrency(nonNegNum(payload.discount)),
      total: roundCurrency(nonNegNum(payload.total)),
      paymentMethod: safePaymentMethod,
      paymentStatus: safePaymentStatus,
      branchId: clipStr(payload.branchId ?? '', LIMITS.id),
      notes: clipStr(payload.notes ?? '', LIMITS.notes),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      let snapshottedItems: LineItem[] = boundedItems;

      await runTransaction(db, async (tx) => {
        // Aggregate required quantities per product ID in case duplicate lines exist
        const qtyByProduct = new Map<string, { name: string; qty: number }>();
        for (const item of boundedItems) {
          if (!item.productId) continue;
          const existing = qtyByProduct.get(item.productId);
          qtyByProduct.set(item.productId, {
            name: item.name,
            qty: Math.round(((existing?.qty || 0) + item.quantity) * 1000) / 1000,
          });
        }

        // Firestore transactions require all reads before writes
        const productUpdates: { ref: ReturnType<typeof doc>; nextStock: number }[] = [];
        const costByProduct = new Map<string, { costPrice: number; costKnown: boolean }>();

        for (const [productId, { name, qty }] of qtyByProduct.entries()) {
          const prodRef = doc(db, `workspaces/${ownerId}/products`, productId);
          const prodSnap = await tx.get(prodRef);
          if (!prodSnap.exists()) {
            throw new Error(`Product "${name}" no longer exists in your catalog. Remove it from cart before checkout.`);
          }
          const prodData = prodSnap.data();
          const tracksStock = prodData.trackStock !== false;
          const currentStock = Number(prodData.stockQuantity ?? 0);
          if (tracksStock && currentStock < qty) {
            throw new Error(`Insufficient stock for "${name}". Available: ${currentStock}, requested: ${qty}.`);
          }
          const rawPurchase = Number(prodData.purchasePrice ?? 0);
          const costKnown = prodData.costConfigured === true || rawPurchase > 0;
          costByProduct.set(productId, {
            costPrice: costKnown ? roundCurrency(nonNegNum(rawPurchase)) : 0,
            costKnown,
          });
          if (tracksStock) {
            const nextStock = Math.max(0, Math.round((currentStock - qty) * 1000) / 1000);
            productUpdates.push({ ref: prodRef, nextStock });
          }
        }

        snapshottedItems = boundedItems.map((item, idx) => {
          if (item.productId && costByProduct.has(item.productId)) {
            const costInfo = costByProduct.get(item.productId)!;
            return {
              ...item,
              costPrice: costInfo.costPrice,
              costKnown: costInfo.costKnown,
            };
          }
          const orig = payload.items[idx];
          const hasExplicitCost = orig?.costKnown === true || (Number(orig?.costPrice) || 0) > 0;
          return {
            ...item,
            costPrice: hasExplicitCost ? roundCurrency(nonNegNum(orig?.costPrice)) : 0,
            costKnown: hasExplicitCost,
          };
        });

        const saleRef = doc(db, `workspaces/${ownerId}/sales`, id);
        tx.set(saleRef, { ...saleBase, items: snapshottedItems });
        for (const upd of productUpdates) {
          tx.update(upd.ref, {
            stockQuantity: upd.nextStock,
            updatedAt: serverTimestamp(),
          });
        }
      });

      return {
        id,
        ...saleBase,
        items: snapshottedItems,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message.startsWith('Insufficient stock') || error.message.includes('no longer exists'))
      ) {
        throw error;
      }
      handleFirestoreError(error, OperationType.WRITE, `workspaces/${ownerId}/sales/${id}`);
    }
  }, [requireUid, settings?.invoicePrefix]);

  const updateSale = useCallback(async (id: string, patch: Partial<Sale>) => {
    const ownerId = requireUid();
    if (!isValidDocId(id)) throw new Error('Invalid invoice identifier.');
    const path = `workspaces/${ownerId}/sales/${id}`;
    if (
      patch.paymentStatus === 'cancelled' ||
      patch.paymentStatus === 'refunded' ||
      patch.paymentStatus === 'partial_refund'
    ) {
      throw new Error('Use the cancel or refund action to cancel or refund a bill.');
    }
    try {
      const ref = doc(db, `workspaces/${ownerId}/sales`, id);
      const liveSnap = await getDoc(ref);
      if (!liveSnap.exists()) {
        throw new Error('Invoice no longer exists.');
      }
      const existingSale = liveSnap.data() as Sale;
      if (isFinalizedSaleStatus(existingSale.paymentStatus)) {
        throw new Error('Cancelled or refunded invoices are locked and cannot be modified.');
      }
      if (existingSale.paymentStatus === 'partial_refund') {
        throw new Error('Partially refunded invoices cannot be edited directly. Issue a further refund if needed.');
      }

      const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (patch.clientId !== undefined) payload.clientId = clipStr(patch.clientId, LIMITS.id);
      if (patch.clientName !== undefined) payload.clientName = clipWithFallback(patch.clientName, LIMITS.name, 'Walk-in Customer');
      if (patch.items !== undefined) {
        if (!Array.isArray(patch.items) || patch.items.length === 0) {
          throw new Error('Invoice must include at least one item.');
        }
        payload.items = patch.items.slice(0, LIMITS.maxLineItems).map((item) => ({
          productId: clipStr(item.productId, LIMITS.id),
          name: clipStr(item.name, LIMITS.name),
          sku: clipStr(item.sku, LIMITS.sku),
          unit: clipWithFallback(item.unit, LIMITS.unit, 'pcs'),
          price: roundCurrency(nonNegNum(item.price)),
          ...(item.costKnown !== undefined ? { costKnown: Boolean(item.costKnown) } : {}),
          ...(item.costPrice !== undefined ? { costPrice: roundCurrency(nonNegNum(item.costPrice)) } : {}),
          quantity: Math.max(0.001, Math.round(nonNegNum(item.quantity, LIMITS.maxStock) * 1000) / 1000),
        }));
      }
      if (patch.subtotal !== undefined) payload.subtotal = roundCurrency(nonNegNum(patch.subtotal));
      if (patch.taxAmount !== undefined) payload.taxAmount = roundCurrency(nonNegNum(patch.taxAmount));
      if (patch.discount !== undefined) payload.discount = roundCurrency(nonNegNum(patch.discount));
      if (patch.total !== undefined) payload.total = roundCurrency(nonNegNum(patch.total));
      if (patch.paymentMethod !== undefined) {
        if (!(ALLOWED_PAYMENT_METHODS as readonly string[]).includes(patch.paymentMethod)) {
          throw new Error('Unsupported payment method.');
        }
        payload.paymentMethod = patch.paymentMethod;
      }
      if (patch.paymentStatus !== undefined) {
        if (!(ALLOWED_PAYMENT_STATUSES as readonly string[]).includes(patch.paymentStatus)) {
          throw new Error('Unsupported payment status.');
        }
        payload.paymentStatus = patch.paymentStatus;
      }
      if (patch.branchId !== undefined) payload.branchId = clipStr(patch.branchId, LIMITS.id);
      if (patch.notes !== undefined) payload.notes = clipStr(patch.notes, LIMITS.notes);

      await updateDoc(ref, payload);
    } catch (error) {
      if (error instanceof Error && !('code' in error)) throw error;
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }, [requireUid]);

  const cancelOrRefundSale = useCallback(async (payload: {
    saleId: string;
    actionType: BillActionType;
    amount?: number;
    refundMethod?: RefundMethod;
    reason?: string;
    notes?: string;
    restockItems?: boolean;
    restockLines?: { productId: string; quantity: number }[];
    authorizedBy?: string;
    authorizedRole?: BillActionRole;
  }): Promise<{ nextStatus: PaymentStatus; refundedAmount: number; restocked: boolean }> => {
    const ownerId = requireUid();
    if (!isValidDocId(payload.saleId)) throw new Error('Invalid invoice identifier.');
    const cleanReason = clipStr(payload.reason ?? '', LIMITS.actionReason);
    const cleanNotes = clipStr(payload.notes ?? '', LIMITS.notes);
    const fallbackActor =
      settings?.userName || user?.displayName || user?.email || 'Owner';
    const cleanAuthorizedBy = clipWithFallback(
      payload.authorizedBy ?? fallbackActor,
      LIMITS.displayName,
      'Owner'
    );
    const safeRole: BillActionRole =
      payload.authorizedRole === 'manager' || payload.authorizedRole === 'staff'
        ? payload.authorizedRole
        : 'owner';
    const shouldAttemptRestock = payload.restockItems !== false;

    const logId = generateDocId('blog');
    const salePath = `workspaces/${ownerId}/sales/${payload.saleId}`;

    try {
      let result: { nextStatus: PaymentStatus; refundedAmount: number; restocked: boolean } = {
        nextStatus: 'cancelled',
        refundedAmount: 0,
        restocked: false,
      };

      await runTransaction(db, async (tx) => {
        const saleRef = doc(db, `workspaces/${ownerId}/sales`, payload.saleId);
        const logRef = doc(db, `workspaces/${ownerId}/billActionLogs`, logId);
        const saleSnap = await tx.get(saleRef);

        if (!saleSnap.exists()) {
          throw new Error('Invoice no longer exists.');
        }

        const pinVerified = false;
        const liveSale = saleSnap.data() as Sale;
        const previousStatus = liveSale.paymentStatus;
        if (isFinalizedSaleStatus(previousStatus)) {
          throw new Error(`This bill is already ${previousStatus} and cannot be modified again.`);
        }

        const rawTotal = nonNegNum(liveSale.total);
        const total = Math.max(0, roundCurrency(rawTotal));
        const prevRefunded = getRefundedAmount(liveSale);
        const remainingRefundable = getRefundableAmount(liveSale);

        let nextStatus: PaymentStatus;
        let nextRefundedTotal = prevRefunded;
        let actionAmount = 0;
        let refundMethod: RefundMethod | undefined;

        if (payload.actionType === 'cancel') {
          if (!canCancelSale(liveSale)) {
            throw new Error('Bills with existing refunds cannot be cancelled. Refund the remaining balance instead.');
          }
          nextStatus = 'cancelled';
          actionAmount = total;
          nextRefundedTotal = 0;
        } else {
          if (!canRefundSale(liveSale)) {
            throw new Error('Only paid or partially paid bills with a remaining balance can be refunded.');
          }
          const requestedAmount =
            payload.actionType === 'refund'
              ? remainingRefundable
              : roundCurrency(nonNegNum(payload.amount, remainingRefundable));
          if (!Number.isFinite(requestedAmount) || requestedAmount <= 0) {
            throw new Error('Refund amount must be greater than zero.');
          }
          if (requestedAmount > remainingRefundable + 0.001) {
            throw new Error(`Refund amount cannot exceed remaining balance (${remainingRefundable}).`);
          }
          const safeRefund = Math.min(remainingRefundable, requestedAmount);
          actionAmount = safeRefund;
          const candidateRefunded = Math.min(total, roundCurrency(prevRefunded + safeRefund));
          nextStatus = candidateRefunded >= total - 0.001 ? 'refunded' : 'partial_refund';
          // Preserve exact equality with liveSale.total for full refunds even on >2-decimal legacy invoices
          nextRefundedTotal =
            nextStatus === 'refunded' ? rawTotal : Math.min(rawTotal, candidateRefunded);
          refundMethod =
            payload.refundMethod && ALLOWED_REFUND_METHODS.includes(payload.refundMethod)
              ? payload.refundMethod
              : 'cash';
        }

        const returned: Record<string, number> = { ...(liveSale.returnedQty ?? {}) };
        const billedByProduct = getBilledQtyByProduct(liveSale.items);
        const wanted = buildRestockWantedMap({
          items: liveSale.items,
          returnedQty: returned,
          actionType: payload.actionType,
          restockLines: payload.restockLines,
          maxQty: LIMITS.maxStock,
        });
        const productUpdates: { ref: ReturnType<typeof doc>; nextStock: number }[] = [];

        if (shouldAttemptRestock) {
          for (const [productId, qty] of wanted.entries()) {
            const prodRef = doc(db, `workspaces/${ownerId}/products`, productId);
            const prodSnap = await tx.get(prodRef);
            if (!prodSnap.exists()) continue;
            if (!shouldAdjustPurchaseStock(prodSnap.data().trackStock)) continue;
            const currentStock = Number(prodSnap.data().stockQuantity ?? 0);
            productUpdates.push({
              ref: prodRef,
              nextStock: Math.min(LIMITS.maxStock, Math.round((currentStock + qty) * 1000) / 1000),
            });
            returned[productId] = Math.round(((returned[productId] ?? 0) + qty) * 1000) / 1000;
          }
        }

        const fullyReturned =
          billedByProduct.size === 0 ||
          [...billedByProduct.entries()].every(([pid, billed]) => (returned[pid] ?? 0) >= billed - 0.0005);
        const salePatch: Record<string, unknown> = {
          paymentStatus: nextStatus,
          returnedQty: returned,
          restocked: fullyReturned,
          actionBy: cleanAuthorizedBy,
          actionAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        if (payload.actionType === 'cancel') {
          if (cleanReason) salePatch.cancelReason = cleanReason;
        } else {
          salePatch.refundedAmount = nextRefundedTotal;
          salePatch.refundMethod = refundMethod;
          if (cleanReason) salePatch.refundReason = cleanReason;
        }

        if (cleanNotes) {
          const existingNote = clipStr(liveSale.notes ?? '', LIMITS.notes);
          const tag = payload.actionType === 'cancel' ? 'Cancel' : 'Refund';
          const combined = existingNote
            ? `${existingNote} | ${tag}: ${cleanNotes}`
            : `${tag}: ${cleanNotes}`;
          salePatch.notes = clipStr(combined, LIMITS.notes);
        }

        const logData: Record<string, unknown> = {
          ownerId,
          saleId: payload.saleId,
          invoiceNumber: clipWithFallback(liveSale.invoiceNumber, LIMITS.invoiceNumber, 'INV'),
          actionType: payload.actionType === 'cancel' ? 'cancel' : nextStatus === 'refunded' ? 'refund' : 'partial_refund',
          previousStatus,
          nextStatus,
          amount: actionAmount,
          reason: cleanReason,
          restocked: productUpdates.length > 0,
          authorizedBy: cleanAuthorizedBy,
          authorizedRole: safeRole,
          pinVerified,
          createdAt: serverTimestamp(),
        };
        if (refundMethod) logData.refundMethod = refundMethod;
        if (cleanNotes) logData.notes = cleanNotes;

        tx.update(saleRef, salePatch);
        for (const upd of productUpdates) {
          tx.update(upd.ref, {
            stockQuantity: upd.nextStock,
            updatedAt: serverTimestamp(),
          });
        }
        tx.set(logRef, logData);

        result = {
          nextStatus,
          refundedAmount: nextRefundedTotal,
          restocked: productUpdates.length > 0,
        };
      });

      return result;
    } catch (error) {
      if (error instanceof Error && !('code' in error)) throw error;
      handleFirestoreError(error, OperationType.UPDATE, salePath);
    }
  }, [requireUid, settings?.userName, user?.displayName, user?.email]);

  const deleteSale = useCallback(async (id: string) => {
    const ownerId = requireUid();
    if (!isValidDocId(id)) throw new Error('Invalid invoice identifier.');
    const ref = doc(db, `workspaces/${ownerId}/sales`, id);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) return;
      if ((snap.data() as Sale).paymentStatus !== 'cancelled') {
        throw new Error('Only cancelled invoices can be deleted. Cancel this invoice first to preserve tax records.');
      }
      await deleteDoc(ref);
    } catch (error) {
      if (error instanceof Error && !('code' in error)) throw error;
      handleFirestoreError(error, OperationType.DELETE, `workspaces/${ownerId}/sales/${id}`);
    }
  }, [requireUid]);

  const savePurchase = useCallback(async (payload: {
    supplierId?: string;
    supplierName?: string;
    items: LineItem[];
    total: number;
    status: PurchaseStatus;
    warehouseId?: string;
    notes?: string;
  }): Promise<Purchase> => {
    const ownerId = requireUid();
    const id = generateDocId('po');
    const purchaseNumber = clipStr(generateDocumentNumber('PO'), LIMITS.purchaseNumber);
    if (!Array.isArray(payload.items) || payload.items.length === 0) {
      throw new Error('Add at least one item to create a purchase order.');
    }
    if (payload.items.length > LIMITS.maxLineItems) {
      throw new Error(`Maximum ${LIMITS.maxLineItems} line items allowed per purchase order.`);
    }
    const boundedItems = payload.items.map((item, idx) => {
      const price = Number(item.price);
      const quantity = Number(item.quantity);
      if (!Number.isFinite(price) || price < 0) {
        throw new Error(`Line #${idx + 1} has an invalid cost.`);
      }
      if (!Number.isFinite(quantity) || quantity <= 0) {
        throw new Error(`Line #${idx + 1} must have a quantity greater than 0.`);
      }
      return {
        productId: clipStr(item.productId, LIMITS.id),
        name: clipStr(item.name, LIMITS.name),
        sku: clipStr(item.sku, LIMITS.sku),
        unit: clipWithFallback(item.unit, LIMITS.unit, 'pcs'),
        price: roundCurrency(nonNegNum(price)),
        quantity: Math.round(nonNegNum(quantity, LIMITS.maxStock) * 1000) / 1000,
      };
    });

    const safeStatus: PurchaseStatus = (ALLOWED_PURCHASE_STATUSES as readonly string[]).includes(payload.status)
      ? payload.status
      : 'ordered';

    const docData = {
      ownerId,
      purchaseNumber,
      supplierId: clipStr(payload.supplierId ?? '', LIMITS.id),
      supplierName: clipWithFallback(payload.supplierName, LIMITS.name, 'Direct Purchase'),
      items: boundedItems,
      total: roundCurrency(nonNegNum(payload.total)),
      status: safeStatus,
      warehouseId: clipStr(payload.warehouseId ?? '', LIMITS.id),
      notes: clipStr(payload.notes ?? '', LIMITS.notes),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await runTransaction(db, async (tx) => {
        const poRef = doc(db, `workspaces/${ownerId}/purchases`, id);
        const productUpdates: {
          ref: ReturnType<typeof doc>;
          nextStock: number;
          nextCost: number | null;
        }[] = [];

        if (payload.status === 'received') {
          const qtyByProduct = new Map<string, number>();
          const costTotals = new Map<string, { cost: number; qty: number }>();
          for (const item of boundedItems) {
            if (!item.productId) continue;
            qtyByProduct.set(
              item.productId,
              Math.round(((qtyByProduct.get(item.productId) || 0) + item.quantity) * 1000) / 1000
            );
            if (item.price > 0 && item.quantity > 0) {
              const prev = costTotals.get(item.productId) ?? { cost: 0, qty: 0 };
              costTotals.set(item.productId, {
                cost: prev.cost + item.price * item.quantity,
                qty: prev.qty + item.quantity,
              });
            }
          }
          for (const [productId, qty] of qtyByProduct.entries()) {
            const prodRef = doc(db, `workspaces/${ownerId}/products`, productId);
            const prodSnap = await tx.get(prodRef);
            if (!prodSnap.exists()) continue;
            const prodData = prodSnap.data();
            if (!shouldAdjustPurchaseStock(prodData.trackStock)) continue;
            const current = Number(prodData.stockQuantity ?? 0);
            const costEntry = costTotals.get(productId);
            const receivedUnitCost = costEntry && costEntry.qty > 0 ? costEntry.cost / costEntry.qty : 0;
            const nextCost = computeWeightedPurchaseCost({
              currentStock: current,
              currentCost: Number(prodData.purchasePrice ?? 0),
              costConfigured: prodData.costConfigured,
              receivedQty: qty,
              receivedUnitCost,
            });
            productUpdates.push({
              ref: prodRef,
              nextStock: Math.min(LIMITS.maxStock, Math.round((current + qty) * 1000) / 1000),
              nextCost,
            });
          }
        }

        tx.set(poRef, docData);
        for (const upd of productUpdates) {
          tx.update(upd.ref, {
            stockQuantity: upd.nextStock,
            ...(upd.nextCost !== null
              ? { purchasePrice: upd.nextCost, costConfigured: true }
              : {}),
            updatedAt: serverTimestamp(),
          });
        }
      });
      return { id, ...docData, createdAt: new Date(), updatedAt: new Date() };
    } catch (error) {
      if (error instanceof Error && !('code' in error)) throw error;
      handleFirestoreError(error, OperationType.WRITE, `workspaces/${ownerId}/purchases/${id}`);
    }
  }, [requireUid]);

  const receivePurchase = useCallback(async (purchase: Purchase) => {
    const ownerId = requireUid();
    if (!isValidDocId(purchase.id)) throw new Error('Invalid purchase order identifier.');
    if (purchase.status === 'received' || purchase.status === 'cancelled') return;
    try {
      await runTransaction(db, async (tx) => {
        const poRef = doc(db, `workspaces/${ownerId}/purchases`, purchase.id);
        const poSnap = await tx.get(poRef);
        if (!poSnap.exists()) {
          throw new Error('Purchase order no longer exists.');
        }
        const liveStatus = poSnap.data().status;
        if (liveStatus === 'received' || liveStatus === 'cancelled') {
          return;
        }
        const liveItems = Array.isArray(poSnap.data().items) ? (poSnap.data().items as LineItem[]) : purchase.items;
        const qtyByProduct = new Map<string, number>();
        const costTotals = new Map<string, { cost: number; qty: number }>();
        for (const item of liveItems) {
          if (!item.productId) continue;
          const q = nonNegNum(item.quantity);
          if (q <= 0) continue;
          qtyByProduct.set(item.productId, Math.round(((qtyByProduct.get(item.productId) || 0) + q) * 1000) / 1000);
          const unitCost = nonNegNum(item.price);
          if (unitCost > 0) {
            const prev = costTotals.get(item.productId) ?? { cost: 0, qty: 0 };
            costTotals.set(item.productId, {
              cost: prev.cost + unitCost * q,
              qty: prev.qty + q,
            });
          }
        }

        const updates: {
          ref: ReturnType<typeof doc>;
          nextStock: number;
          nextCost: number | null;
        }[] = [];
        for (const [productId, qty] of qtyByProduct.entries()) {
          const prodRef = doc(db, `workspaces/${ownerId}/products`, productId);
          const prodSnap = await tx.get(prodRef);
          if (!prodSnap.exists()) continue;
          const prodData = prodSnap.data();
          if (!shouldAdjustPurchaseStock(prodData.trackStock)) continue;
          const current = Number(prodData.stockQuantity ?? 0);
          const costEntry = costTotals.get(productId);
          const receivedUnitCost = costEntry && costEntry.qty > 0 ? costEntry.cost / costEntry.qty : 0;
          const nextCost = computeWeightedPurchaseCost({
            currentStock: current,
            currentCost: Number(prodData.purchasePrice ?? 0),
            costConfigured: prodData.costConfigured,
            receivedQty: qty,
            receivedUnitCost,
          });
          updates.push({
            ref: prodRef,
            nextStock: Math.min(LIMITS.maxStock, Math.round((current + qty) * 1000) / 1000),
            nextCost,
          });
        }

        tx.update(poRef, {
          status: 'received',
          updatedAt: serverTimestamp(),
        });
        for (const upd of updates) {
          tx.update(upd.ref, {
            stockQuantity: upd.nextStock,
            ...(upd.nextCost !== null
              ? { purchasePrice: upd.nextCost, costConfigured: true }
              : {}),
            updatedAt: serverTimestamp(),
          });
        }
      });
    } catch (error) {
      if (error instanceof Error && error.message.includes('no longer exists')) throw error;
      handleFirestoreError(error, OperationType.UPDATE, `workspaces/${ownerId}/purchases/${purchase.id}`);
    }
  }, [requireUid]);

  const cancelPurchase = useCallback(async (id: string) => {
    const ownerId = requireUid();
    if (!isValidDocId(id)) throw new Error('Invalid purchase order identifier.');
    try {
      await runTransaction(db, async (tx) => {
        const poRef = doc(db, `workspaces/${ownerId}/purchases`, id);
        const poSnap = await tx.get(poRef);
        if (!poSnap.exists()) {
          throw new Error('Purchase order no longer exists.');
        }
        const liveStatus = poSnap.data().status;
        if (!canCancelPurchaseStatus(liveStatus)) {
          if (liveStatus === 'received') {
            throw new Error('Received purchase orders cannot be cancelled because stock has already been updated.');
          }
          return;
        }
        tx.update(poRef, {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
      });
    } catch (error) {
      if (error instanceof Error && !('code' in error)) throw error;
      handleFirestoreError(error, OperationType.UPDATE, `workspaces/${ownerId}/purchases/${id}`);
    }
  }, [requireUid]);

  const deletePurchase = useCallback(async (id: string) => {
    const ownerId = requireUid();
    if (!isValidDocId(id)) throw new Error('Invalid purchase order identifier.');
    try {
      await deleteDoc(doc(db, `workspaces/${ownerId}/purchases`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `workspaces/${ownerId}/purchases/${id}`);
    }
  }, [requireUid]);

  const saveWarehouse = useCallback(async (data: Partial<Warehouse> & { id?: string }) => {
    const ownerId = requireUid();
    const id = data.id || generateDocId('wh');
    if (!isValidDocId(id)) throw new Error('Invalid warehouse identifier.');
    const colPath = `workspaces/${ownerId}/warehouses`;
    try {
      const ref = doc(db, colPath, id);
      const cleanName = clipStr(data.name, LIMITS.name);
      const cleanLocation = clipStr(data.location, LIMITS.location);
      if (!cleanName || !cleanLocation) throw new Error('Warehouse name and location are required.');
      const clean = {
        name: cleanName,
        location: cleanLocation,
        manager: clipStr(data.manager ?? '', LIMITS.displayName),
        capacity: clipStr(data.capacity ?? '', LIMITS.capacity),
        status: (data.status === 'inactive' ? 'inactive' : 'active') as EntityStatus,
        updatedAt: serverTimestamp(),
      };
      if (data.id) await updateDoc(ref, clean);
      else await setDoc(ref, { ownerId, ...clean, createdAt: serverTimestamp() });
    } catch (error) {
      if (error instanceof Error && !('code' in error)) throw error;
      handleFirestoreError(error, data.id ? OperationType.UPDATE : OperationType.CREATE, `${colPath}/${id}`);
    }
  }, [requireUid]);

  const deleteWarehouse = useCallback(async (id: string) => {
    const ownerId = requireUid();
    if (!isValidDocId(id)) throw new Error('Invalid warehouse identifier.');
    try {
      await deleteDoc(doc(db, `workspaces/${ownerId}/warehouses`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `workspaces/${ownerId}/warehouses/${id}`);
    }
  }, [requireUid]);

  const saveBranch = useCallback(async (data: Partial<Branch> & { id?: string }) => {
    const ownerId = requireUid();
    const id = data.id || generateDocId('br');
    if (!isValidDocId(id)) throw new Error('Invalid branch identifier.');
    const colPath = `workspaces/${ownerId}/branches`;
    try {
      const ref = doc(db, colPath, id);
      const cleanName = clipStr(data.name, LIMITS.name);
      const cleanAddress = clipStr(data.address, LIMITS.address);
      if (!cleanName || !cleanAddress) throw new Error('Branch name and address are required.');
      const clean = {
        name: cleanName,
        address: cleanAddress,
        phone: clipStr(data.phone ?? '', LIMITS.phone),
        manager: clipStr(data.manager ?? '', LIMITS.displayName),
        status: (data.status === 'inactive' ? 'inactive' : 'active') as EntityStatus,
        updatedAt: serverTimestamp(),
      };
      if (data.id) await updateDoc(ref, clean);
      else await setDoc(ref, { ownerId, ...clean, createdAt: serverTimestamp() });
    } catch (error) {
      if (error instanceof Error && !('code' in error)) throw error;
      handleFirestoreError(error, data.id ? OperationType.UPDATE : OperationType.CREATE, `${colPath}/${id}`);
    }
  }, [requireUid]);

  const deleteBranch = useCallback(async (id: string) => {
    const ownerId = requireUid();
    if (!isValidDocId(id)) throw new Error('Invalid branch identifier.');
    try {
      await deleteDoc(doc(db, `workspaces/${ownerId}/branches`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `workspaces/${ownerId}/branches/${id}`);
    }
  }, [requireUid]);

  const saveStaff = useCallback(async (data: Partial<Staff> & { id?: string }) => {
    const ownerId = requireUid();
    const id = data.id || generateDocId('stf');
    if (!isValidDocId(id)) throw new Error('Invalid staff identifier.');
    const colPath = `workspaces/${ownerId}/staff`;
    try {
      const ref = doc(db, colPath, id);
      const cleanName = clipStr(data.name, LIMITS.name);
      if (!cleanName) throw new Error('Employee name is required.');
      const clean = {
        name: cleanName,
        email: clipStr(data.email ?? '', LIMITS.email),
        phone: clipStr(data.phone ?? '', LIMITS.phone),
        role: clipWithFallback(data.role, LIMITS.role, 'Staff'),
        salary: roundCurrency(nonNegNum(data.salary)),
        branchId: clipStr(data.branchId ?? '', LIMITS.id),
        joinedDate: clipWithFallback(data.joinedDate, LIMITS.date, formatLocalDateKey()),
        status: (data.status === 'inactive' ? 'inactive' : 'active') as EntityStatus,
        updatedAt: serverTimestamp(),
      };
      if (data.id) await updateDoc(ref, clean);
      else await setDoc(ref, { ownerId, ...clean, createdAt: serverTimestamp() });
    } catch (error) {
      if (error instanceof Error && !('code' in error)) throw error;
      handleFirestoreError(error, data.id ? OperationType.UPDATE : OperationType.CREATE, `${colPath}/${id}`);
    }
  }, [requireUid]);

  const deleteStaff = useCallback(async (id: string) => {
    const ownerId = requireUid();
    if (!isValidDocId(id)) throw new Error('Invalid staff identifier.');
    try {
      await deleteDoc(doc(db, `workspaces/${ownerId}/staff`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `workspaces/${ownerId}/staff/${id}`);
    }
  }, [requireUid]);

  const savePayroll = useCallback(async (data: Partial<Payroll> & { id?: string }) => {
    const ownerId = requireUid();
    const id = data.id || generateDocId('pay');
    if (!isValidDocId(id)) throw new Error('Invalid payroll identifier.');
    const colPath = `workspaces/${ownerId}/payroll`;
    try {
      const ref = doc(db, colPath, id);
      const cleanStaffName = clipStr(data.staffName, LIMITS.name);
      if (!cleanStaffName) throw new Error('Employee name is required.');
      const clean = {
        staffId: sanitizePayrollStaffId(data.staffId),
        staffName: cleanStaffName,
        amount: roundCurrency(nonNegNum(data.amount)),
        month: clipWithFallback(data.month, LIMITS.month, formatLocalMonthKey()),
        status: (data.status === 'paid' ? 'paid' : 'pending') as PayrollStatus,
        notes: clipStr(data.notes ?? '', LIMITS.payrollNotes),
        updatedAt: serverTimestamp(),
      };
      if (data.id) await updateDoc(ref, clean);
      else await setDoc(ref, { ownerId, ...clean, createdAt: serverTimestamp() });
    } catch (error) {
      if (error instanceof Error && !('code' in error)) throw error;
      handleFirestoreError(error, data.id ? OperationType.UPDATE : OperationType.CREATE, `${colPath}/${id}`);
    }
  }, [requireUid]);

  const deletePayroll = useCallback(async (id: string) => {
    const ownerId = requireUid();
    if (!isValidDocId(id)) throw new Error('Invalid payroll identifier.');
    try {
      await deleteDoc(doc(db, `workspaces/${ownerId}/payroll`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `workspaces/${ownerId}/payroll/${id}`);
    }
  }, [requireUid]);

  const saveExpense = useCallback(async (data: Partial<Expense> & { id?: string }) => {
    const ownerId = requireUid();
    const id = data.id || generateDocId('exp');
    if (!isValidDocId(id)) throw new Error('Invalid expense identifier.');
    const colPath = `workspaces/${ownerId}/expenses`;
    try {
      const ref = doc(db, colPath, id);
      const cleanTitle = clipStr(data.title, LIMITS.name);
      if (!cleanTitle) throw new Error('Expense title is required.');
      const clean = {
        title: cleanTitle,
        amount: roundCurrency(nonNegNum(data.amount)),
        category: clipWithFallback(data.category, LIMITS.role, 'Operations'),
        date: clipWithFallback(data.date, LIMITS.date, formatLocalDateKey()),
        notes: clipStr(data.notes ?? '', LIMITS.notes),
        updatedAt: serverTimestamp(),
      };
      if (data.id) await updateDoc(ref, clean);
      else await setDoc(ref, { ownerId, ...clean, createdAt: serverTimestamp() });
    } catch (error) {
      if (error instanceof Error && !('code' in error)) throw error;
      handleFirestoreError(error, data.id ? OperationType.UPDATE : OperationType.CREATE, `${colPath}/${id}`);
    }
  }, [requireUid]);

  const deleteExpense = useCallback(async (id: string) => {
    const ownerId = requireUid();
    if (!isValidDocId(id)) throw new Error('Invalid expense identifier.');
    try {
      await deleteDoc(doc(db, `workspaces/${ownerId}/expenses`, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `workspaces/${ownerId}/expenses/${id}`);
    }
  }, [requireUid]);

  const submitBugReport = useCallback(async (subject: string, description: string, severity: BugSeverity) => {
    const ownerId = requireUid();
    const cleanSubject = clipStr(subject, LIMITS.subject);
    const cleanDescription = clipStr(description, LIMITS.bugDesc);
    if (!cleanSubject || !cleanDescription) {
      throw new Error('Please provide both a subject and description.');
    }
    const safeSeverity: BugSeverity =
      severity === 'low' || severity === 'high' ? severity : 'medium';
    const id = generateDocId('bug');
    try {
      await setDoc(doc(db, 'bugReports', id), {
        ownerId,
        subject: cleanSubject,
        description: cleanDescription,
        severity: safeSeverity,
        userEmail: clipWithFallback(user?.email, LIMITS.email, 'unknown@billvuz.app'),
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `bugReports/${id}`);
    }
  }, [requireUid, user?.email]);

  return (
    <WorkspaceContext.Provider
      value={{
        settings,
        settingsLoading,
        appConfig,
        dataLoading,
        products,
        categories,
        clients,
        suppliers,
        sales,
        purchases,
        warehouses,
        branches,
        staff,
        payroll,
        expenses,
        billActionLogs,
        isOnline,
        syncStatus,
        retrySync,
        saveSettings,
        saveCategory,
        deleteCategory,
        saveProduct,
        deleteProduct,
        saveClient,
        deleteClient,
        saveSupplier,
        deleteSupplier,
        completeSale,
        updateSale,
        cancelOrRefundSale,
        deleteSale,
        savePurchase,
        receivePurchase,
        cancelPurchase,
        deletePurchase,
        saveWarehouse,
        deleteWarehouse,
        saveBranch,
        deleteBranch,
        saveStaff,
        deleteStaff,
        savePayroll,
        deletePayroll,
        saveExpense,
        deleteExpense,
        submitBugReport,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
