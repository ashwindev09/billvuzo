export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export type PaymentMethod = 'cash' | 'card' | 'upi' | 'bank' | 'credit';
export type PaymentStatus = 'paid' | 'pending' | 'partial' | 'partial_refund' | 'refunded' | 'cancelled';
export type RefundMethod = 'cash' | 'card' | 'upi' | 'bank' | 'credit' | 'store_credit';
export type BillActionType = 'cancel' | 'refund' | 'partial_refund';
export type BillActionRole = 'owner' | 'manager' | 'staff';
export type PurchaseStatus = 'ordered' | 'received' | 'cancelled';
export type EntityStatus = 'active' | 'inactive';
export type UserRole = 'user' | 'admin';
export type InvoiceTheme = 'standard' | 'thermal';
export type PayrollStatus = 'paid' | 'pending';
export type BugSeverity = 'low' | 'medium' | 'high';
export type BugStatus = 'open' | 'in_progress' | 'resolved';
export type SyncStatus = 'online' | 'reconnecting' | 'offline';
export type AdminAuditAction =
  | 'user_create'
  | 'user_update'
  | 'user_bulk_update'
  | 'user_delete'
  | 'ticket_update'
  | 'ticket_delete'
  | 'config_update'
  | 'workspace_update'
  | 'workspace_delete';
export type AdminAuditTargetType = 'user' | 'ticket' | 'config' | 'workspace';

export interface UserProfile {
  id: string;
  ownerId: string;
  email: string;
  displayName: string;
  businessName?: string;
  phone?: string;
  address?: string;
  currency?: string;
  totalRevenue?: number;
  totalExpenses?: number;
  totalProfit?: number;
  role: UserRole;
  isSuspended: boolean;
  createdAt?: any;
  updatedAt?: any;
  lastLoginAt?: any;
}

export interface WorkspaceSettings {
  id?: string;
  ownerId: string;
  businessName: string;
  businessEmail?: string;
  businessPhone?: string;
  businessAddress?: string;
  businessTaxId?: string;
  businessType?: string;
  userName?: string;
  userPhone?: string;
  currency: string;
  taxRate: number;
  invoicePrefix: string;
  invoiceTheme: InvoiceTheme;
  enableGst: boolean;
  enableWarehouse: boolean;
  enableBranch: boolean;
  enableSuppliers: boolean;
  enableInvoicePopup: boolean;
  useBlueTheme?: boolean;
  enableBillCancellation?: boolean;
  enableBillRefunds?: boolean;
  requireBillActionPin?: boolean;
  billActionPinHash?: string;
  billActionPinSalt?: string;
  setupComplete: boolean;
  createdAt?: any;
  updatedAt?: any;
}

export interface AppConfig {
  announcement: string;
  maintenanceMode: boolean;
  updatedAt?: any;
}

export interface Category {
  id: string;
  ownerId: string;
  name: string;
  description?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface Product {
  id: string;
  ownerId: string;
  name: string;
  sku: string;
  barcode?: string;
  description?: string;
  purchasePrice: number;
  costConfigured?: boolean;
  sellingPrice: number;
  unit: string;
  stockQuantity: number;
  minStockLevel: number;
  trackStock?: boolean;
  categoryId?: string;
  warehouseId?: string;
  branchId?: string;
  imageUrl?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface Client {
  id: string;
  ownerId: string;
  name: string;
  email?: string;
  phone?: string;
  address?: string;
  taxId?: string;
  branchId?: string;
  balance?: number;
  createdAt?: any;
  updatedAt?: any;
}

export interface Supplier {
  id: string;
  ownerId: string;
  name: string;
  contactPerson?: string;
  email?: string;
  phone?: string;
  address?: string;
  taxId?: string;
  balance?: number;
  createdAt?: any;
  updatedAt?: any;
}

export interface LineItem {
  productId: string;
  name: string;
  sku: string;
  unit: string;
  price: number;
  costPrice?: number;
  costKnown?: boolean;
  quantity: number;
}

export interface Sale {
  id: string;
  ownerId: string;
  invoiceNumber: string;
  clientId?: string;
  clientName?: string;
  items: LineItem[];
  subtotal: number;
  taxAmount: number;
  discount: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  refundedAmount?: number;
  refundMethod?: RefundMethod;
  refundReason?: string;
  cancelReason?: string;
  restocked?: boolean;
  returnedQty?: Record<string, number>;
  actionBy?: string;
  actionAt?: any;
  branchId?: string;
  notes?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface BillActionLog {
  id: string;
  ownerId: string;
  saleId: string;
  invoiceNumber: string;
  actionType: BillActionType;
  previousStatus: PaymentStatus;
  nextStatus: PaymentStatus;
  amount: number;
  refundMethod?: RefundMethod;
  reason: string;
  notes?: string;
  restocked: boolean;
  authorizedBy: string;
  authorizedRole: BillActionRole;
  pinVerified: boolean;
  createdAt?: any;
}

export interface Purchase {
  id: string;
  ownerId: string;
  purchaseNumber: string;
  supplierId?: string;
  supplierName?: string;
  items: LineItem[];
  total: number;
  status: PurchaseStatus;
  warehouseId?: string;
  notes?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface Warehouse {
  id: string;
  ownerId: string;
  name: string;
  location: string;
  manager?: string;
  capacity?: string;
  status: EntityStatus;
  createdAt?: any;
  updatedAt?: any;
}

export interface Branch {
  id: string;
  ownerId: string;
  name: string;
  address: string;
  phone?: string;
  manager?: string;
  status: EntityStatus;
  createdAt?: any;
  updatedAt?: any;
}

export interface Staff {
  id: string;
  ownerId: string;
  name: string;
  email?: string;
  phone?: string;
  role: string;
  salary: number;
  branchId?: string;
  joinedDate?: string;
  status: EntityStatus;
  createdAt?: any;
  updatedAt?: any;
}

export interface Payroll {
  id: string;
  ownerId: string;
  staffId: string;
  staffName: string;
  amount: number;
  month: string;
  status: PayrollStatus;
  notes?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface Expense {
  id: string;
  ownerId: string;
  title: string;
  amount: number;
  category: string;
  date: string;
  notes?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface BugReport {
  id: string;
  ownerId: string;
  subject: string;
  description: string;
  severity: BugSeverity;
  userEmail: string;
  status: BugStatus;
  createdAt?: any;
  updatedAt?: any;
}

export interface AdminAuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: AdminAuditAction;
  targetType: AdminAuditTargetType;
  targetId: string;
  targetLabel?: string;
  summary: string;
  details?: string;
  createdAt?: any;
}

export interface AuthUser {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  photoURL?: string;
  isAdmin: boolean;
  isPrimaryAdminEmail: boolean;
}

export type PageRoute =
  | 'dashboard'
  | 'pos'
  | 'invoices'
  | 'sales_history'
  | 'products'
  | 'purchases'
  | 'warehouses'
  | 'clients'
  | 'suppliers'
  | 'branches'
  | 'staff'
  | 'payroll'
  | 'expenses'
  | 'reports'
  | 'settings'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'legal'
  | 'admin';

export type AdminSubTab =
  | 'overview'
  | 'users'
  | 'spreadsheet'
  | 'inspector'
  | 'analytics'
  | 'reports'
  | 'audit'
  | 'config';

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}
