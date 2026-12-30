export interface BusinessTypeOption {
  value: string;
  label: string;
}

export const BUSINESS_TYPE_OPTIONS: readonly BusinessTypeOption[] = [
  { value: 'Retail', label: 'Retail Store' },
  { value: 'Wholesale', label: 'Wholesale & Distribution' },
  { value: 'Pharmacy', label: 'Pharmacy & Healthcare' },
  { value: 'Cafe', label: 'Cafe' },
  { value: 'Restaurant', label: 'Cafe / Restaurant' },
  { value: 'Services', label: 'Services & Agency' },
] as const;

const CAFE_THEME_TYPES = new Set([
  'cafe',
  'restaurant',
  'cafe / restaurant',
  'cafe/restaurant',
]);

export function isCafeBusinessType(businessType?: string | null): boolean {
  if (!businessType || typeof businessType !== 'string') return false;
  return CAFE_THEME_TYPES.has(businessType.trim().toLowerCase());
}

export function isCafeThemeActive(
  businessType?: string | null,
  useBlueTheme?: boolean | null
): boolean {
  if (!isCafeBusinessType(businessType)) return false;
  return !useBlueTheme;
}

export function getDefaultInvoiceTheme(businessType?: string | null): 'standard' | 'thermal' {
  return isCafeBusinessType(businessType) ? 'thermal' : 'standard';
}

export function resolveDefaultInvoiceTheme(
  businessType?: string | null,
  configuredTheme?: 'standard' | 'thermal' | null
): 'standard' | 'thermal' {
  if (isCafeBusinessType(businessType)) return 'thermal';
  return configuredTheme === 'thermal' ? 'thermal' : 'standard';
}

export interface BrandPalette {
  primary: string;
  primaryHover: string;
  primaryLight: string;
  tint: string;
  borderTint: string;
  expenseLine: string;
  expenseDotOnTooltip: string;
  reportExpenseBar: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipMutedText: string;
  tooltipPositiveText: string;
  tooltipNegativeText: string;
  barInactive: string;
  negativeBarActive: string;
  negativeBarInactive: string;
}

export function getBrandPalette(isCafe: boolean): BrandPalette {
  if (isCafe) {
    return {
      primary: '#DC2626',
      primaryHover: '#B91C1C',
      primaryLight: '#EF4444',
      tint: '#FEF2F2',
      borderTint: '#FECACA',
      // Use crisp charcoal slate for Expenses in Cafe mode so Revenue (crimson) stays unmistakably distinct
      expenseLine: '#475569',
      expenseDotOnTooltip: '#CBD5E1',
      reportExpenseBar: '#475569',
      tooltipBg: '#B91C1C',
      tooltipBorder: 'rgba(252, 165, 165, 0.35)',
      tooltipMutedText: '#FEE2E2',
      tooltipPositiveText: '#86EFAC',
      tooltipNegativeText: '#FEF08A',
      barInactive: '#F1F5F9',
      negativeBarActive: '#334155',
      negativeBarInactive: '#CBD5E1',
    };
  }

  return {
    primary: '#2563EB',
    primaryHover: '#1D4ED8',
    primaryLight: '#3B82F6',
    tint: '#EFF6FF',
    borderTint: '#DBEAFE',
    expenseLine: '#DC2626',
    expenseDotOnTooltip: '#F87171',
    reportExpenseBar: '#CBD5E1',
    tooltipBg: '#1D4ED8',
    tooltipBorder: 'rgba(96, 165, 250, 0.3)',
    tooltipMutedText: '#DBEAFE',
    tooltipPositiveText: '#86EFAC',
    tooltipNegativeText: '#FECACA',
    barInactive: '#EEF2F6',
    negativeBarActive: '#DC2626',
    negativeBarInactive: '#FECACA',
  };
}

export function applyBrandTheme(isCafe: boolean): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (isCafe) {
    root.setAttribute('data-theme', 'cafe');
  } else {
    root.removeAttribute('data-theme');
  }

  const favicon = document.getElementById('app-favicon') as HTMLLinkElement | null;
  if (favicon) {
    const nextHref = isCafe ? '/icon-cafe.svg?v=2' : '/icon.svg?v=2';
    if (favicon.getAttribute('href') !== nextHref) {
      favicon.setAttribute('href', nextHref);
    }
  }

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute('content', isCafe ? '#DC2626' : '#2563EB');
  }
}
