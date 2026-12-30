import { PageRoute } from '../types';

export const MOBILE_BREAKPOINT_PX = 768;

export function isMobileAllowedRoute(route: PageRoute): boolean {
  return route !== 'admin';
}

export function resolveEffectiveAppRoute({
  selectedRoute,
  isMobile,
  isPrimaryAdmin,
  isAdmin,
}: {
  selectedRoute: PageRoute | null;
  isMobile: boolean;
  isPrimaryAdmin: boolean;
  isAdmin: boolean;
}): PageRoute {
  if (isPrimaryAdmin) {
    return 'admin';
  }
  if (selectedRoute) {
    if (isMobile && !isMobileAllowedRoute(selectedRoute)) {
      return 'dashboard';
    }
    return selectedRoute;
  }
  return isAdmin && !isMobile ? 'admin' : 'dashboard';
}

export function getRouteDisplayLabel(route: PageRoute): string {
  switch (route) {
    case 'dashboard':
      return 'Dashboard';
    case 'pos':
      return 'Point of Sale';
    case 'invoices':
      return 'Invoices';
    case 'sales_history':
      return 'Sales History';
    case 'products':
      return 'Products';
    case 'purchases':
      return 'Purchases';
    case 'warehouses':
      return 'Warehouses';
    case 'clients':
      return 'Customers';
    case 'suppliers':
      return 'Suppliers';
    case 'branches':
      return 'Branches';
    case 'staff':
      return 'Staff & HRM';
    case 'payroll':
      return 'Payroll';
    case 'expenses':
      return 'Expenses';
    case 'reports':
      return 'Reports & GST';
    case 'settings':
      return 'Settings';
    case 'contact':
      return 'Support';
    case 'privacy':
      return 'Privacy Policy';
    case 'terms':
      return 'Terms of Service';
    case 'legal':
      return 'Legal Notice';
    case 'admin':
      return 'Admin Portal';
    default:
      return 'Workspace';
  }
}
