/**
 * Customer route-target exports.
 *
 * Every Customer Portal page is now a real implementation (Phases 13.1–13.7).
 * No placeholder remains in the active Customer route family.
 */
export { default as CustomerDashboardPage } from './CustomerDashboardPage';
export { default as CustomerOrdersPage } from './CustomerOrdersPage';
export { default as CustomerOrderDetailPage } from './CustomerOrderDetailPage';
export { default as CustomerWalletPage } from './CustomerWalletPage';
export { default as CustomerWalletLayout } from './CustomerWalletLayout';
export { default as CustomerTransactionsPage } from './CustomerTransactionsPage';
export { default as CustomerPayoutsPage } from './CustomerPayoutsPage';
export { default as CustomerProfilePage } from './CustomerProfilePage';
// Customer Order Requests (OR.6).
export { default as CustomerNewRequestPage } from './requests/CustomerNewRequestPage';
export { default as CustomerRequestDetailPage } from './requests/CustomerRequestDetailPage';
