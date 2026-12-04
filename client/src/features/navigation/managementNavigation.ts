import type { ComponentType } from 'react';
import type { LucideProps } from 'lucide-react';
import {
  Banknote,
  ChartColumn,
  FileSearch,
  Inbox,
  Fuel,
  HandCoins,
  Landmark,
  LayoutDashboard,
  Package,
  PlusCircle,
  ScrollText,
  Settings,
  Truck,
  UserCog,
  Users,
  WalletCards,
} from 'lucide-react';
import { PERMISSIONS as P } from '../auth/permissions';
import { hasPermission } from '../auth/permissionUtils';

/**
 * Central Management navigation definition (Phase 11.2).
 *
 * Grouping follows docs/page_structure.md §2 exactly:
 *   Overview → Operations → Finance → Administration
 * (Reports lives under Administration, NOT Finance.)
 *
 * Every `permission` here is the SAME `PERMISSIONS.*` constant the matching
 * route uses in routeTree.tsx — the equality is asserted in verification so the
 * sidebar can never show an item whose route would 403 (or hide one that
 * wouldn't). Sidebar visibility is UX only; RequirePermission still guards the
 * route and the backend authorizes every request.
 */
export type ManagementNavGroupId =
  | 'overview'
  | 'operations'
  | 'finance'
  | 'administration';

export interface ManagementNavItem {
  id: string;
  label: string;
  to: string;
  /** Permission gate. Omitted only for a role-scoped item (see `roles`). */
  permission?: string;
  /**
   * Role gate, for modules the backend restricts by ROLE rather than
   * permission (a permission is grantable to other management roles from the
   * Settings role matrix, so it cannot express "administrators only").
   */
  roles?: readonly string[];
  icon: ComponentType<LucideProps>;
  /** Visually subordinate row (Create Order under Orders). */
  indent?: boolean;
}

export interface ManagementNavGroup {
  id: ManagementNavGroupId;
  label: string;
  items: ManagementNavItem[];
}

export const MANAGEMENT_NAVIGATION: readonly ManagementNavGroup[] = [
  {
    id: 'overview',
    label: 'Overview',
    items: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        to: '/management/dashboard',
        permission: P.DASHBOARD_READ,
        icon: LayoutDashboard,
      },
    ],
  },
  {
    id: 'operations',
    label: 'Operations',
    items: [
      {
        id: 'orders',
        label: 'Orders',
        to: '/management/orders',
        permission: P.ORDERS_READ,
        icon: Package,
      },
      {
        id: 'orders-new',
        label: 'Create Order',
        to: '/management/orders/new',
        permission: P.ORDERS_CREATE,
        icon: PlusCircle,
        indent: true,
      },
      {
        // Customer Order Requests review queue (OR.5). The layout adds the
        // pending-count badge.
        id: 'order-requests',
        label: 'Order Requests',
        to: '/management/orders/requests',
        permission: P.ORDERS_CREATE,
        icon: Inbox,
        indent: true,
      },
      {
        id: 'customers',
        label: 'Customers',
        to: '/management/customers',
        permission: P.CUSTOMERS_READ,
        icon: Users,
      },
      {
        id: 'drivers',
        label: 'Drivers',
        to: '/management/drivers',
        permission: P.DRIVERS_READ,
        icon: Truck,
      },
    ],
  },
  {
    id: 'finance',
    label: 'Finance',
    items: [
      {
        id: 'wallets',
        label: 'Customer Wallets',
        to: '/management/wallets',
        permission: P.WALLETS_READ,
        icon: WalletCards,
      },
      {
        id: 'payouts',
        label: 'Customer Payouts',
        to: '/management/payouts',
        permission: P.PAYOUTS_READ,
        icon: Banknote,
      },
      {
        id: 'settlements',
        label: 'Driver Settlements',
        to: '/management/driver-settlements',
        permission: P.SETTLEMENTS_READ,
        icon: HandCoins,
      },
      {
        id: 'finance',
        label: 'Finance',
        to: '/management/finance',
        permission: P.FINANCE_READ,
        icon: Landmark,
      },
      {
        // FR.12A.6 — role-scoped like the backend (requireRole ADMIN / FINANCE).
        id: 'historical-reconciliations',
        label: 'Ledger Reconciliation',
        to: '/management/finance/historical-reconciliations',
        roles: ['ADMIN', 'FINANCE'],
        icon: FileSearch,
        indent: true,
      },
    ],
  },
  {
    id: 'administration',
    label: 'Administration',
    items: [
      {
        id: 'employees',
        label: 'Employees',
        to: '/management/employees',
        permission: P.EMPLOYEES_READ,
        icon: UserCog,
      },
      {
        id: 'reports',
        label: 'Reports',
        to: '/management/reports',
        permission: P.REPORTS_READ,
        icon: ChartColumn,
      },
      {
        id: 'driver-expenses',
        label: 'Driver Expenses',
        to: '/management/driver-expenses',
        roles: ['ADMIN'],
        icon: Fuel,
      },
      {
        id: 'audit-logs',
        label: 'Audit Logs',
        to: '/management/audit-logs',
        permission: P.AUDIT_READ,
        icon: ScrollText,
      },
      {
        id: 'settings',
        label: 'Settings',
        to: '/management/settings',
        permission: P.SETTINGS_READ,
        icon: Settings,
      },
    ],
  },
];

/** Pure: is a single nav item visible for this permission set + role? */
export function isNavItemVisible(
  item: ManagementNavItem,
  permissions: readonly string[],
  roleCode: string | null | undefined,
): boolean {
  if (item.permission !== undefined && !hasPermission(permissions, item.permission)) return false;
  if (item.roles !== undefined && (!roleCode || !item.roles.includes(roleCode))) return false;
  // An item must declare at least one gate; an ungated item is never shown.
  return item.permission !== undefined || item.roles !== undefined;
}

/**
 * Pure: the navigation visible for a hydrated permission array (+ role code
 * for the few role-scoped items). Items the user cannot access are dropped; a
 * group with no remaining items is removed (no empty section headings).
 * UX only — every route and endpoint is independently guarded.
 */
export function buildManagementNavigation(
  permissions: readonly string[],
  roleCode?: string | null,
): ManagementNavGroup[] {
  return MANAGEMENT_NAVIGATION.map((group) => ({
    ...group,
    items: group.items.filter((item) => isNavItemVisible(item, permissions, roleCode)),
  })).filter((group) => group.items.length > 0);
}

/**
 * The id of the single active nav item for a pathname, or null.
 *
 * An item matches when the pathname equals its `to` or is nested under it
 * (`to` + "/..."). The MOST specific match wins (longest `to`), so
 * `/management/orders/new` activates "Create Order" only — never also "Orders"
 * — and `/management/orders/:id` activates "Orders" only.
 */
export function getActiveManagementNavId(pathname: string): string | null {
  let best: { id: string; length: number } | null = null;
  for (const group of MANAGEMENT_NAVIGATION) {
    for (const item of group.items) {
      const matches =
        pathname === item.to || pathname.startsWith(`${item.to}/`);
      if (matches && (best === null || item.to.length > best.length)) {
        best = { id: item.id, length: item.to.length };
      }
    }
  }
  return best?.id ?? null;
}
