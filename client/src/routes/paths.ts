/**
 * Central route path constants.
 *
 * Phase 10.2 scope: plain URL constants for redirects and (later) <Link> targets.
 * This is intentionally NOT a navigation / permission registry — permission-aware
 * navigation is Phase 11.2, auth guards are Phase 10.5.
 */
export const paths = {
  root: '/',

  auth: {
    root: '/auth',
    login: '/auth/login',
  },

  management: {
    root: '/management',
    dashboard: '/management/dashboard',
    orders: '/management/orders',
    orderNew: '/management/orders/new',
    /** Customer Order Requests review queue (OR.5, orders.create). */
    orderRequests: '/management/orders/requests',
    orderRequestDetail: (id = ':id') => `/management/orders/requests/${id}`,
    orderDetail: (id = ':id') => `/management/orders/${id}`,
    customers: '/management/customers',
    customerDetail: (id = ':id') => `/management/customers/${id}`,
    drivers: '/management/drivers',
    driverDetail: (id = ':id') => `/management/drivers/${id}`,
    wallets: '/management/wallets',
    walletDetail: (customerId = ':customerId') =>
      `/management/wallets/${customerId}`,
    payouts: '/management/payouts',
    driverSettlements: '/management/driver-settlements',
    driverSettlementDetail: (id = ':id') =>
      `/management/driver-settlements/${id}`,
    finance: '/management/finance',
    /** FR.12A.6 — ADMIN / FINANCE (by role). */
    historicalReconciliations: '/management/finance/historical-reconciliations',
    historicalReconciliationDetail: (id = ':id') =>
      `/management/finance/historical-reconciliations/${id}`,
    reports: '/management/reports',
    employees: '/management/employees',
    employeeDetail: (id = ':id') => `/management/employees/${id}`,
    driverExpenses: '/management/driver-expenses',
    auditLogs: '/management/audit-logs',
    settings: '/management/settings',
  },

  driver: {
    root: '/driver',
    /** My Jobs (Phase 12.1) — the Driver Portal landing page. */
    jobs: '/driver/jobs',
    /** Job Detail (Phase 12.2). `jobType` is the lowercase URL segment ('collection' | 'delivery') — see driverJobRoute.ts. */
    jobDetail: (jobType: string = ':jobType', orderId = ':orderId') =>
      `/driver/jobs/${jobType}/${orderId}`,
    /** Completed work history (Phase 12.5). */
    completed: '/driver/completed',
    /** Failed / Returned work history (Phase 12.5). */
    failed: '/driver/failed',
    /** My Cash (Phase 12.5). */
    cash: '/driver/cash',
  },

  customer: {
    root: '/customer',
    dashboard: '/customer/dashboard',
    orders: '/customer/orders',
    orderDetail: (id = ':id') => `/customer/orders/${id}`,
    /** Customer Order Requests (OR.6). */
    requests: '/customer/requests',
    requestNew: '/customer/requests/new',
    requestDetail: (id = ':id') => `/customer/requests/${id}`,
    wallet: '/customer/wallet',
    transactions: '/customer/transactions',
    payouts: '/customer/payouts',
    profile: '/customer/profile',
  },

  public: {
    track: '/track',
  },
} as const;
