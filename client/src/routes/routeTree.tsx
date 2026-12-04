import type { ReactNode } from 'react';
import type { RouteObject } from 'react-router-dom';
import { Navigate } from 'react-router-dom';

import AuthLayout from '../layouts/AuthLayout';
import ManagementLayout from '../layouts/ManagementLayout';
import DriverLayout from '../layouts/DriverLayout';
import CustomerLayout from '../layouts/CustomerLayout';
import PublicLayout from '../layouts/PublicLayout';

import AuthBootstrapBoundary from './guards/AuthBootstrapBoundary';
import RootRedirect from './guards/RootRedirect';
import GuestOnly from './guards/GuestOnly';
import RequirePortal from './guards/RequirePortal';
import RequirePermission from './guards/RequirePermission';
import RequireRole from './guards/RequireRole';

import NotFoundPage from '../pages/NotFoundPage';
import UnauthorizedPage from '../pages/UnauthorizedPage';
import LoginPage from '../pages/auth/LoginPage';
import PublicTrackingPage from '../pages/public/PublicTrackingPage';
import { PERMISSIONS as P } from '../features/auth/permissions';
import OrdersListPage from '../pages/management/orders/OrdersListPage';
import CreateOrderPage from '../pages/management/orders/create/CreateOrderPage';
import OrderRequestsListPage from '../pages/management/order-requests/OrderRequestsListPage';
import OrderRequestReviewPage from '../pages/management/order-requests/OrderRequestReviewPage';
import OrderDetailPage from '../pages/management/orders/detail/OrderDetailPage';
import CustomersListPage from '../pages/management/customers/CustomersListPage';
import CustomerDetailPage from '../pages/management/customers/CustomerDetailPage';
import DriversListPage from '../pages/management/drivers/DriversListPage';
import DriverDetailPage from '../pages/management/drivers/DriverDetailPage';
import WalletsListPage from '../pages/management/wallets/WalletsListPage';
import WalletDetailPage from '../pages/management/wallets/WalletDetailPage';
import PayoutsListPage from '../pages/management/payouts/PayoutsListPage';
import SettlementsListPage from '../pages/management/settlements/SettlementsListPage';
import SettlementDetailPage from '../pages/management/settlements/SettlementDetailPage';
import ManagementDashboardPage from '../pages/management/dashboard/ManagementDashboardPage';
import FinancePage from '../pages/management/finance/FinancePage';
import ReportsPage from '../pages/management/reports/ReportsPage';
import EmployeesListPage from '../pages/management/employees/EmployeesListPage';
import EmployeeDetailPage from '../pages/management/employees/EmployeeDetailPage';
import AuditLogsPage from '../pages/management/audit/AuditLogsPage';
import DriverExpensesPage from '../pages/management/driver-expenses/DriverExpensesPage';
import SettingsPage from '../pages/management/settings/SettingsPage';
import HistoricalReconciliationsPage from '../pages/management/finance/historical-reconciliation/HistoricalReconciliationsPage';
import HistoricalReconciliationDetailPage from '../pages/management/finance/historical-reconciliation/HistoricalReconciliationDetailPage';
import { HISTORICAL_RECONCILIATION_ROLES } from '../pages/management/finance/historical-reconciliation/historicalReconciliationModel';
import MyJobsPage from '../pages/driver/MyJobsPage';
import DriverJobDetailPage from '../pages/driver/DriverJobDetailPage';
import DriverCompletedPage from '../pages/driver/DriverCompletedPage';
import DriverFailedPage from '../pages/driver/DriverFailedPage';
import DriverCashPage from '../pages/driver/DriverCashPage';
import {
  CustomerDashboardPage,
  CustomerOrdersPage,
  CustomerOrderDetailPage,
  CustomerWalletPage,
  CustomerWalletLayout,
  CustomerTransactionsPage,
  CustomerPayoutsPage,
  CustomerProfilePage,
  CustomerNewRequestPage,
  CustomerRequestDetailPage,
} from '../pages/customer/customerPages';

/**
 * Phase 10.5 — Auth bootstrap + portal isolation + permission guards.
 *
 * Guard order:  AuthBootstrapBoundary → RequirePortal (auth + role family)
 *               → RequirePermission (page permission) → page.
 *
 * FRONTEND GUARDS ARE UX ONLY. Every backend endpoint independently enforces
 * authentication, permissions, ownership and IDOR prevention. Hiding a route
 * never secures an API.
 *
 * `/track` sits OUTSIDE the bootstrap boundary — public, no auth wait.
 * NotFound (`*`) is also outside — an unknown route is not a forbidden route.
 *
 * Management page → required permission (backend catalog, verified live):
 *   dashboard      dashboard.read      customers[/:id]  customers.read
 *   orders         orders.read         drivers[/:id]    drivers.read
 *   orders/new     orders.create       wallets[/:id]    wallets.read
 *   orders/:id     orders.read         payouts          payouts.read
 *   driver-settlements[/:id] settlements.read   finance  finance.read
 *   reports        reports.read        employees[/:id]  employees.read
 *   audit-logs     audit.read          settings         settings.read
 *
 * Notes matching the seed catalog: DISPATCHER & FINANCE hold settings.read
 * (Settings page is readable; settings.manage controls are gated later);
 * reports.read belongs to all three Management roles (no extra finance.read
 * requirement); audit.read is ADMIN-only.
 */

/** A single guarded page: `RequirePermission` wrapping one element. */
function permitted(
  permission: string | readonly string[],
  element: ReactNode,
): Pick<RouteObject, 'element' | 'children'> {
  return {
    element: <RequirePermission permission={permission} />,
    children: [{ index: true, element }],
  };
}

const managementChildren: RouteObject[] = [
  { index: true, element: <Navigate to="/management/dashboard" replace /> },
  { path: 'dashboard', ...permitted(P.DASHBOARD_READ, <ManagementDashboardPage />) },
  { path: 'orders', ...permitted(P.ORDERS_READ, <OrdersListPage />) },
  // Static `orders/new` before dynamic `orders/:id` (React Router also ranks
  // the static segment higher regardless of declaration order).
  { path: 'orders/new', ...permitted(P.ORDERS_CREATE, <CreateOrderPage />) },
  // Customer Order Requests (OR.5) — static `orders/requests` before `orders/:id`.
  { path: 'orders/requests', ...permitted(P.ORDERS_CREATE, <OrderRequestsListPage />) },
  { path: 'orders/requests/:id', ...permitted(P.ORDERS_CREATE, <OrderRequestReviewPage />) },
  { path: 'orders/:id', ...permitted(P.ORDERS_READ, <OrderDetailPage />) },
  { path: 'customers', ...permitted(P.CUSTOMERS_READ, <CustomersListPage />) },
  { path: 'customers/:id', ...permitted(P.CUSTOMERS_READ, <CustomerDetailPage />) },
  { path: 'drivers', ...permitted(P.DRIVERS_READ, <DriversListPage />) },
  { path: 'drivers/:id', ...permitted(P.DRIVERS_READ, <DriverDetailPage />) },
  { path: 'wallets', ...permitted(P.WALLETS_READ, <WalletsListPage />) },
  { path: 'wallets/:customerId', ...permitted(P.WALLETS_READ, <WalletDetailPage />) },
  { path: 'payouts', ...permitted(P.PAYOUTS_READ, <PayoutsListPage />) },
  { path: 'driver-settlements', ...permitted(P.SETTLEMENTS_READ, <SettlementsListPage />) },
  { path: 'driver-settlements/:id', ...permitted(P.SETTLEMENTS_READ, <SettlementDetailPage />) },
  { path: 'finance', ...permitted(P.FINANCE_READ, <FinancePage />) },
  // Historical ledger reconciliation (FR.12A.6) — ADMIN / FINANCE by ROLE,
  // matching the backend's requireRole (finance.read is grantable to other
  // roles, so it cannot express this).
  {
    path: 'finance/historical-reconciliations',
    element: <RequireRole roles={HISTORICAL_RECONCILIATION_ROLES} />,
    children: [
      { index: true, element: <HistoricalReconciliationsPage /> },
      { path: ':id', element: <HistoricalReconciliationDetailPage /> },
    ],
  },
  { path: 'reports', ...permitted(P.REPORTS_READ, <ReportsPage />) },
  { path: 'employees', ...permitted(P.EMPLOYEES_READ, <EmployeesListPage />) },
  { path: 'employees/:id', ...permitted(P.EMPLOYEES_READ, <EmployeeDetailPage />) },
  // Driver Expenses — ADMIN only (ROLE-gated, matching the backend's
  // requireRole("ADMIN"); a permission could be granted to other roles).
  {
    path: 'driver-expenses',
    element: <RequireRole roles={['ADMIN']} />,
    children: [{ index: true, element: <DriverExpensesPage /> }],
  },
  { path: 'audit-logs', ...permitted(P.AUDIT_READ, <AuditLogsPage />) },
  { path: 'settings', ...permitted(P.SETTINGS_READ, <SettingsPage />) },
];

const driverChildren: RouteObject[] = [
  { index: true, element: <Navigate to="/driver/jobs" replace /> },
  // My Jobs (Phase 12.1) — the Driver Portal landing page. Unified
  // Collection + Delivery current-work list; see MyJobsPage.
  { path: 'jobs', element: <MyJobsPage /> },
  // Job Detail (Phase 12.2) — deep-link safe, jobType is validated inside
  // the page itself (route-safe fallback for an unrecognized segment).
  { path: 'jobs/:jobType/:orderId', element: <DriverJobDetailPage /> },
  // Phase 12.5 — the remaining READ-ONLY Driver surfaces.
  { path: 'completed', element: <DriverCompletedPage /> },
  { path: 'failed', element: <DriverFailedPage /> },
  { path: 'cash', element: <DriverCashPage /> },
  // Legacy Phase 10.2 placeholder routes (task §53/§85). The job-oriented
  // "My Jobs" experience (Phase 12.1) replaced the order-oriented list, and
  // there is deliberately NO exact "out for delivery" filtered page — so
  // both legacy paths redirect to the canonical Driver landing route rather
  // than pretending to be something they are not.
  { path: 'orders', element: <Navigate to="/driver/jobs" replace /> },
  { path: 'orders/:id', element: <Navigate to="/driver/jobs" replace /> },
  { path: 'out-for-delivery', element: <Navigate to="/driver/jobs" replace /> },
];

const customerChildren: RouteObject[] = [
  { index: true, element: <Navigate to="/customer/dashboard" replace /> },
  { path: 'dashboard', element: <CustomerDashboardPage /> },
  { path: 'orders', element: <CustomerOrdersPage /> },
  { path: 'orders/:id', element: <CustomerOrderDetailPage /> },
  // Customer Order Requests (OR.6). Static `requests/new` before `requests/:id`.
  { path: 'requests/new', element: <CustomerNewRequestPage /> },
  { path: 'requests/:id', element: <CustomerRequestDetailPage /> },
  // Wallet (handoff §3.4, D1-B): one Wallet page with Transactions / Payouts
  // tabs. A pathless layout route — the three URLs are unchanged.
  {
    element: <CustomerWalletLayout />,
    children: [
      { path: 'wallet', element: <CustomerWalletPage /> },
      { path: 'transactions', element: <CustomerTransactionsPage /> },
      { path: 'payouts', element: <CustomerPayoutsPage /> },
    ],
  },
  { path: 'profile', element: <CustomerProfilePage /> },
];

export const routeTree: RouteObject[] = [
  {
    element: <AuthBootstrapBoundary />,
    children: [
      { path: '/', element: <RootRedirect /> },
      { path: 'unauthorized', element: <UnauthorizedPage /> },

      {
        path: 'auth',
        element: <GuestOnly />,
        children: [
          {
            element: <AuthLayout />,
            children: [
              { index: true, element: <Navigate to="/auth/login" replace /> },
              { path: 'login', element: <LoginPage /> },
            ],
          },
        ],
      },

      {
        path: 'management',
        element: <RequirePortal portal="management" />,
        children: [{ element: <ManagementLayout />, children: managementChildren }],
      },

      {
        path: 'driver',
        element: <RequirePortal portal="driver" />,
        children: [{ element: <DriverLayout />, children: driverChildren }],
      },

      {
        path: 'customer',
        element: <RequirePortal portal="customer" />,
        children: [{ element: <CustomerLayout />, children: customerChildren }],
      },
    ],
  },

  // Public — outside the auth bootstrap boundary (Phase 14.1).
  {
    path: 'track',
    element: <PublicLayout />,
    children: [{ index: true, element: <PublicTrackingPage /> }],
  },

  { path: '*', element: <NotFoundPage /> },
];
