import React, { useEffect } from 'react';
import {
  X,
  AlertTriangle,
  CheckCircle2,
  Info,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { ToastItem } from '../../types';

export function BentoCard({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card',
        className
      )}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3.5 sm:gap-4 pb-2">
      <div className="space-y-1 min-w-0">
        <h1 className="text-[24px] sm:text-[32px] leading-[1.18] font-semibold tracking-[-0.025em] text-[#0F172A] break-words">
          {title}
        </h1>
        {description && (
          <p className="text-[13.5px] sm:text-[14px] text-[#64748B] leading-relaxed">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
          {actions}
        </div>
      )}
    </div>
  );
}

export function StatTile({
  label,
  value,
  meta,
  trend,
  tone = 'default',
  icon: Icon,
}: {
  label: string;
  value: string;
  meta?: string;
  trend?: string;
  tone?: 'default' | 'positive' | 'warning' | 'danger' | 'accent';
  icon?: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
}) {
  const trendClass = {
    default: 'text-[#64748B]',
    positive: 'text-[#16A34A]',
    warning: 'text-[#D97706]',
    danger: 'text-[#DC2626]',
    accent: 'text-[#2563EB]',
  }[tone];

  const iconWrapClass = {
    default: 'bg-[#F1F5F9] text-[#475569]',
    positive: 'bg-[#F0FDF4] text-[#16A34A]',
    warning: 'bg-[#FFFBEB] text-[#D97706]',
    danger: 'bg-[#FEF2F2] text-[#DC2626]',
    accent: 'bg-[#EFF6FF] text-[#2563EB]',
  }[tone];

  return (
    <div className="bg-white border border-[#E2E8F0]/85 rounded-[20px] sm:rounded-[22px] p-4 sm:p-5 shadow-card flex flex-col justify-between gap-2.5 sm:gap-3 hover:border-[#93C5FD] transition-colors min-w-0">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <span className="text-[12.5px] sm:text-[13px] font-medium text-[#475569] truncate">{label}</span>
        {Icon && (
          <span
            className={cn(
              'w-8 h-8 rounded-full flex items-center justify-center shrink-0',
              iconWrapClass
            )}
          >
            <Icon size={15} strokeWidth={1.85} />
          </span>
        )}
      </div>
      <span className="text-[20px] sm:text-[24px] leading-tight font-semibold tracking-[-0.02em] tabular-nums text-[#0F172A] truncate">
        {value}
      </span>
      {(trend || meta) && (
        <div className="flex items-center gap-2 text-[11.5px] sm:text-[12px] min-w-0">
          {trend && <span className={cn('font-semibold whitespace-nowrap', trendClass)}>{trend}</span>}
          {meta && <span className="text-[#94A3B8] truncate">{meta}</span>}
        </div>
      )}
    </div>
  );
}

export function StatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  const normalized = (status || '').toLowerCase();
  const label =
    normalized
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase()) || 'Unknown';

  const toneClass = (() => {
    if (['paid', 'active', 'received', 'resolved', 'in_stock', 'in stock'].includes(normalized)) {
      return 'bg-[#F0FDF4] text-[#16A34A] border-[#BBF7D0]';
    }
    if (
      [
        'pending',
        'partial',
        'partial_refund',
        'ordered',
        'in_progress',
        'low_stock',
        'low stock',
        'medium',
      ].includes(normalized)
    ) {
      return 'bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]';
    }
    if (
      [
        'cancelled',
        'refunded',
        'inactive',
        'overdue',
        'out_of_stock',
        'out of stock',
        'high',
        'suspended',
      ].includes(normalized)
    ) {
      return 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]';
    }
    if (['service'].includes(normalized)) {
      return 'bg-[#EFF6FF] text-[#2563EB] border-[#BFDBFE]';
    }
    return 'bg-[#F1F5F9] text-[#64748B] border-[#E2E8F0]';
  })();

  return (
    <span
      className={cn(
        'inline-flex items-center px-2.5 py-0.5 text-[11px] font-semibold rounded-full border whitespace-nowrap',
        toneClass,
        className
      )}
    >
      {label}
    </span>
  );
}

export const StatusText = StatusBadge;

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card py-16 px-6 flex flex-col items-center text-center gap-4">
      <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
        <Icon size={22} strokeWidth={1.75} />
      </div>
      <div className="space-y-1 max-w-sm">
        <h3 className="text-[16px] font-semibold text-[#0F172A]">{title}</h3>
        <p className="text-[14px] text-[#64748B] leading-relaxed">{description}</p>
      </div>
      {actionLabel && onAction && (
        <button type="button" onClick={onAction} className={primaryBtnClass}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <>
      <div className="md:hidden space-y-2.5">
        {Array.from({ length: Math.min(rows, 4) }).map((_, r) => (
          <div
            key={r}
            className="bg-white border border-[#E2E8F0]/85 rounded-[20px] p-4 shadow-card space-y-2.5"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="h-4 bg-[#E2E8F0] rounded-full animate-pulse w-2/5" />
              <div className="h-4 bg-[#F1F5F9] rounded-full animate-pulse w-1/4" />
            </div>
            <div className="h-3.5 bg-[#F1F5F9] rounded-full animate-pulse w-3/5" />
            <div className="flex items-center justify-between pt-1">
              <div className="h-5 bg-[#E2E8F0] rounded-full animate-pulse w-1/3" />
              <div className="h-8 bg-[#F1F5F9] rounded-full animate-pulse w-20" />
            </div>
          </div>
        ))}
      </div>
      <div className="hidden md:block bg-white border border-[#E2E8F0]/85 rounded-[24px] shadow-card overflow-hidden">
        <div
          className="bg-[#F8FAFC] border-b border-[#EEF2F6] px-5 py-3.5 grid gap-4"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: cols }).map((_, i) => (
            <div key={i} className="h-3 bg-[#E2E8F0] rounded-full animate-pulse w-20" />
          ))}
        </div>
        <div className="divide-y divide-[#EEF2F6]">
          {Array.from({ length: rows }).map((_, r) => (
            <div
              key={r}
              className="px-5 py-4 grid gap-4"
              style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: cols }).map((_, c) => (
                <div key={c} className="h-4 bg-[#F1F5F9] rounded-full animate-pulse w-3/4" />
              ))}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

export function Pagination({
  page,
  totalItems,
  pageSize = 10,
  onPageChange,
}: {
  page: number;
  totalItems: number;
  pageSize?: number;
  onPageChange: (next: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems <= pageSize) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(totalItems, page * pageSize);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-t border-[#EEF2F6] bg-white text-[12px] text-[#64748B]">
      <span className="tabular-nums text-center sm:text-left">
        Showing <span className="font-semibold text-[#0F172A]">{start}</span>–
        <span className="font-semibold text-[#0F172A]">{end}</span> of{' '}
        <span className="font-semibold text-[#0F172A]">{totalItems}</span>
      </span>
      <div className="flex items-center justify-center sm:justify-end gap-2">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          className="inline-flex items-center justify-center gap-1 px-3.5 min-h-[44px] md:min-h-[34px] py-1.5 rounded-full border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#EFF6FF] hover:text-[#2563EB] hover:border-[#93C5FD] disabled:opacity-40 disabled:cursor-not-allowed font-medium"
        >
          <ChevronLeft size={14} strokeWidth={1.75} />
          Prev
        </button>
        <span className="px-2 tabular-nums text-[#64748B] font-medium whitespace-nowrap">
          Page {page} of {totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          disabled={page >= totalPages}
          className="inline-flex items-center justify-center gap-1 px-3.5 min-h-[44px] md:min-h-[34px] py-1.5 rounded-full border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#EFF6FF] hover:text-[#2563EB] hover:border-[#93C5FD] disabled:opacity-40 disabled:cursor-not-allowed font-medium"
        >
          Next
          <ChevronRight size={14} strokeWidth={1.75} />
        </button>
      </div>
    </div>
  );
}

export function Modal({
  open,
  title,
  description,
  onClose,
  size = 'md',
  children,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  const maxWidth = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  }[size];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#0F172A]/35 print-modal-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          'w-full bg-white border border-[#E2E8F0] rounded-t-[24px] sm:rounded-[24px] shadow-capsule max-h-[92dvh] flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] sm:pb-0 print-modal-dialog',
          maxWidth
        )}
      >
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 sm:py-5 border-b border-[#EEF2F6] shrink-0 no-print">
          <div className="space-y-0.5 min-w-0">
            <h2 className="text-[17px] font-semibold tracking-[-0.015em] text-[#0F172A] leading-snug break-words">
              {title}
            </h2>
            {description && (
              <p className="text-[13px] text-[#64748B] leading-snug">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-11 h-11 md:w-10 md:h-10 rounded-full flex items-center justify-center text-[#94A3B8] hover:text-[#2563EB] hover:bg-[#EFF6FF] shrink-0 -mr-1.5 -mt-1.5"
          >
            <X size={18} strokeWidth={1.85} />
          </button>
        </div>
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 print-modal-body">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  onConfirm,
  onCancel,
  loading = false,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[55] flex items-center justify-center p-4 bg-[#0F172A]/45"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !loading) onCancel();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        className="w-full max-w-sm bg-white border border-[#E2E8F0] rounded-[24px] p-6 space-y-5 shadow-capsule"
      >
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-full bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center shrink-0">
            <AlertTriangle size={18} strokeWidth={1.85} />
          </div>
          <div className="space-y-1">
            <h3 className="text-[15px] font-semibold text-[#0F172A]">{title}</h3>
            <p className="text-[13px] text-[#64748B] leading-relaxed">{message}</p>
          </div>
        </div>
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className={cn(secondaryBtnClass, 'w-full sm:w-auto')}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 min-h-[44px] md:min-h-[40px] h-11 md:h-10 text-[13px] font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-50 disabled:cursor-not-allowed rounded-full whitespace-nowrap"
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  if (!toasts.length) return null;
  return (
    <div
      className="fixed inset-x-3 sm:inset-x-auto sm:right-5 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-5 z-[60] flex flex-col gap-2 sm:w-full sm:max-w-sm pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.type === 'success'
            ? CheckCircle2
            : toast.type === 'error'
            ? AlertCircle
            : Info;
        const badgeTone =
          toast.type === 'success'
            ? 'bg-[#F0FDF4] text-[#16A34A]'
            : toast.type === 'error'
            ? 'bg-[#FEF2F2] text-[#DC2626]'
            : 'bg-[#EFF6FF] text-[#2563EB]';

        return (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-center gap-3 px-4 py-3 bg-white border border-[#E2E8F0] rounded-2xl shadow-capsule text-[#0F172A]"
          >
            <span className={cn('w-7 h-7 rounded-full flex items-center justify-center shrink-0', badgeTone)}>
              <Icon size={15} strokeWidth={2} />
            </span>
            <span className="flex-1 text-[13px] font-medium leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="text-[#94A3B8] hover:text-[#2563EB] w-9 h-9 md:w-7 md:h-7 flex items-center justify-center rounded-full hover:bg-[#EFF6FF] -mr-1.5 shrink-0"
            >
              <X size={14} strokeWidth={1.85} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export const inputClass =
  'w-full h-11 md:h-10 px-3.5 text-[14px] text-[#0F172A] bg-white border border-[#E2E8F0] rounded-[12px] outline-none focus:border-[#2563EB] focus:shadow-[0_0_0_3px_rgba(37,99,235,0.2)] placeholder:text-[#94A3B8] disabled:bg-[#F1F5F9] disabled:text-[#94A3B8]';

export const textareaClass =
  'w-full p-3.5 text-[14px] text-[#0F172A] bg-white border border-[#E2E8F0] rounded-[12px] outline-none focus:border-[#2563EB] focus:shadow-[0_0_0_3px_rgba(37,99,235,0.2)] placeholder:text-[#94A3B8] disabled:bg-[#F1F5F9] resize-y';

export const selectClass =
  'w-full h-11 md:h-10 px-3.5 text-[14px] text-[#0F172A] bg-white border border-[#E2E8F0] rounded-[12px] outline-none focus:border-[#2563EB] focus:shadow-[0_0_0_3px_rgba(37,99,235,0.2)] disabled:bg-[#F1F5F9]';

export const primaryBtnClass =
  'inline-flex items-center justify-center gap-2 px-4 h-11 md:h-10 text-[13px] font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed rounded-full whitespace-nowrap shrink-0';

export const obsidianBtnClass =
  'inline-flex items-center justify-center gap-2 px-4 h-11 md:h-10 text-[13px] font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed rounded-full whitespace-nowrap shrink-0';

export const secondaryBtnClass =
  'inline-flex items-center justify-center gap-2 px-4 h-11 md:h-10 text-[13px] font-semibold text-[#0F172A] bg-white border border-[#E2E8F0] hover:bg-[#EFF6FF] hover:text-[#2563EB] hover:border-[#93C5FD] active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed rounded-full whitespace-nowrap shrink-0';

export const ghostBtnClass =
  'inline-flex items-center justify-center gap-2 px-3.5 h-11 md:h-9 text-[13px] font-medium text-[#475569] hover:text-[#2563EB] hover:bg-[#EFF6FF] disabled:opacity-50 disabled:cursor-not-allowed rounded-full whitespace-nowrap shrink-0';

export const labelClass = 'block text-[12px] font-semibold text-[#475569] mb-1.5';
