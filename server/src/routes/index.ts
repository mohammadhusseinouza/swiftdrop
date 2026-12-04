import { Router } from "express";
import { prisma } from "../db/prisma";
import { AppError } from "../shared/errors/app-error";
import { authRouter } from "../modules/auth/auth.routes";
import { auditRouter } from "../modules/audit/audit-read.routes";
import { customerRouter } from "../modules/customers/customer.routes";
import { customerDashboardRouter } from "../modules/customer-dashboard/customer-dashboard.routes";
import { customerOrderRouter } from "../modules/customer-orders/customer-order.routes";
import { customerPayoutRouter } from "../modules/customer-payouts/customer-payout.routes";
import { customerProfileRouter } from "../modules/customer-profile/customer-profile.routes";
import { customerOrderRequestRouter } from "../modules/customer-order-requests/customer-order-request.routes";
import { customerWalletRouter } from "../modules/customer-wallet/customer-wallet.routes";
import { dashboardRouter } from "../modules/dashboard/dashboard.routes";
import { driverRouter } from "../modules/drivers/driver.routes";
import { driverCashRouter } from "../modules/driver-cash/driver-cash.routes";
import { driverOrderActionRouter, driverOrderRouter } from "../modules/driver-orders/driver-order.routes";
import { driverJobRouter } from "../modules/driver-jobs/driver-job.routes";
import { driverHistoryRouter } from "../modules/driver-history/driver-history.routes";
import { fuelSettingsRouter } from "../modules/driver-expenses/fuel-settings.routes";
import { driverExpensesRouter } from "../modules/driver-expenses/driver-expenses.routes";
import { employeeRouter } from "../modules/employees/employee.routes";
import {
  driverParcelCollectionRouter,
  parcelCollectionOrderRouter,
} from "../modules/parcel-collection/parcel-collection.routes";
import { financeRouter } from "../modules/finance/finance.routes";
import { financialReleaseActivationRouter } from "../modules/financial-release/financial-release-activation.routes";
import { historicalReconciliationRouter } from "../modules/historical-reconciliation/historical-reconciliation.routes";
import { historicalOwnershipRouter } from "../modules/historical-ownership/historical-ownership.routes";
import { orderRouter } from "../modules/orders/order.routes";
import { orderRequestRouter } from "../modules/order-requests/order-request.routes";
import { payoutRouter } from "../modules/payouts/payout.routes";
import { referenceDataRouter } from "../modules/reference-data/reference-data.routes";
import { reportRouter } from "../modules/reports/report.routes";
import { settingRouter } from "../modules/settings/setting.routes";
import { settlementRouter } from "../modules/settlements/settlement.routes";
import { customerTrackingRouter, publicTrackingRouter } from "../modules/tracking/tracking.routes";
import { walletRouter } from "../modules/wallets/wallet.routes";
import { walletTransactionRouter } from "../modules/wallets/wallet-transaction.routes";

export const apiRouter = Router();

apiRouter.use("/auth", authRouter);
// Audit Search (Phase 9.4, audit.read only — independently gated from
// dashboard.read/reports.read/finance.read, all of which are intentionally
// insufficient for audit history).
apiRouter.use("/audit-logs", auditRouter);
apiRouter.use("/customers", customerRouter);
// Management Dashboard (Phase 9.1, Management/Finance/Dispatcher only —
// dashboard.read; detailed finance figures additionally require
// finance.read, enforced inside the service layer).
apiRouter.use("/dashboard", dashboardRouter);
apiRouter.use("/drivers", driverRouter);
// Employee Management (Phase 11.14, Admin-only via employees.read /
// employees.manage) — User + Employee + management-role assignment.
apiRouter.use("/employees", employeeRouter);
// Driver Portal (own-scope, read-only in Phase 7.1) — a separate namespace
// from the Management /drivers CRUD routes above.
apiRouter.use("/driver/me", driverOrderRouter);
// Driver Cash (Phase 8.1, own-scope, read-only) — GET /api/v1/driver/me/cash.
apiRouter.use("/driver/me", driverCashRouter);
// Driver Portal action routes (Phase 7.2+) — POST /api/v1/driver/orders/:id/pickup
// per docs/implementation_plan.md, deliberately without the /me/ segment.
apiRouter.use("/driver", driverOrderActionRouter);
// Phase 11.17.3 — Parcel Collection (Driver own-job actions + Driver-safe
// active Failed Collection Reasons list). Mounted at /api/v1/driver like the
// existing Driver action routes.
apiRouter.use("/driver", driverParcelCollectionRouter);
// Phase 12.1 — "My Jobs" (read-only, Collection + Delivery combined).
// GET /api/v1/driver/jobs.
apiRouter.use("/driver", driverJobRouter);
// Phase 12.5 — Driver Work History (read-only, Collection + Delivery
// combined, chronological). GET /api/v1/driver/history.
apiRouter.use("/driver", driverHistoryRouter);
// Driver Expenses (independent module, Admin-only) — fuel settings history.
// Never connected to finance, driver cash, settlements, wallets or orders.
apiRouter.use("/driver-expenses/fuel-settings", fuelSettingsRouter);
// Driver profiles (default vehicle) + daily expense records — same isolation.
apiRouter.use("/driver-expenses", driverExpensesRouter);
apiRouter.use("/orders", orderRouter);
// OR.4 — Customer Order Requests review queue (orders.create; requirements §57).
apiRouter.use("/order-requests", orderRequestRouter);
// Phase 11.17.3 — Parcel Collection Management read + assign/reassign/
// reschedule/receive-at-company. A second router on /api/v1/orders,
// following the same /orders/:id/<action> convention as orderRouter.
apiRouter.use("/orders", parcelCollectionOrderRouter);
apiRouter.use("/settings", referenceDataRouter);
apiRouter.use("/system-settings", settingRouter);
// Customer Wallet Ledger Foundation (Phase 8.2, Management/Finance only).
apiRouter.use("/wallets", walletRouter);
// Customer Payouts (Phase 8.5, Management/Finance only).
apiRouter.use("/payouts", payoutRouter);
// Driver Settlements (Phase 8.6, Management/Finance only).
apiRouter.use("/driver-settlements", settlementRouter);
// Wallet transaction corrections (Phase 8.8) — POST /wallet-transactions/:id/reverse.
apiRouter.use("/wallet-transactions", walletTransactionRouter);
// Driver Cash / Company Finance adjustments + reversals (Phase 8.8, Management/Finance only).
// Driver cash historical reconciliation (FR.12A.5) — by ROLE (ADMIN / FINANCE),
// mounted before the permission-based /finance router. Writes stay disabled
// unless DRIVER_CASH_HISTORICAL_RECONCILIATION_ENABLED=true.
apiRouter.use("/finance/historical-reconciliations", historicalReconciliationRouter);
// FR.12A.11 — historical ownership resolution / company-assumed liability (ADMIN + FINANCE only).
apiRouter.use("/finance/historical-ownership", historicalOwnershipRouter);
apiRouter.use("/finance", financeRouter);
// Settlement-Based Financial Release activation (FR.11A, ADMIN role only).
// Activation stays impossible unless FINANCIAL_RELEASE_ACTIVATION_AUTHORIZED=true.
apiRouter.use("/admin/financial-release", financialReleaseActivationRouter);
// Reports (Phase 9.3, reports.read — Management/Dispatcher/Finance).
apiRouter.use("/reports", reportRouter);
// Phase 11.17.6 — Customer/Public tracking BACKEND CONTRACTS ONLY (no
// Customer Portal / Public Tracking UI yet). Own-scope, customer.orders.
// read_own — matches the existing "/driver/me" own-scope namespace pattern.
apiRouter.use("/customer/me", customerTrackingRouter);
// Phase 13.1 — Customer Portal Dashboard (self-scoped, read-only). Same
// "/customer/me" own-scope namespace; authenticate -> requirePortal
// ("customer") -> authorize("customer.dashboard.read_own").
apiRouter.use("/customer/me", customerDashboardRouter);
// Phase 13.2 — Customer "My Orders" (self-scoped, read-only, paginated).
// GET /api/v1/customer/me/orders; authorize("customer.orders.read_own").
apiRouter.use("/customer/me", customerOrderRouter);
// Phase 13.4 — Customer Wallet summary (self-scoped, read-only).
// GET /api/v1/customer/me/wallet; authorize("customer.wallet.read_own").
apiRouter.use("/customer/me", customerWalletRouter);
// Phase 13.6 — Customer Payout History (self-scoped, read-only, paginated).
// GET /api/v1/customer/me/payouts; authorize("customer.payouts.read_own").
apiRouter.use("/customer/me", customerPayoutRouter);
// Phase 13.7 — Customer Profile (self-scoped, read-only). Same "/customer/me"
// own-scope namespace; authenticate -> requirePortal("customer") ->
// authorize("customer.profile.read_own"). GET /api/v1/customer/me/profile.
apiRouter.use("/customer/me", customerProfileRouter);
// OR.3 — Customer Order Requests (self-scoped; requirements §57). Same
// "/customer/me" own-scope namespace; authenticate -> requirePortal
// ("customer") -> authorize("customer.order_requests.manage_own").
apiRouter.use("/customer/me", customerOrderRequestRouter);
// UNAUTHENTICATED public route (requirements.md §36) — deliberately mounted
// directly on apiRouter, not nested under any authenticated namespace.
apiRouter.use("/track", publicTrackingRouter);

apiRouter.get("/health", async (_req, res, next) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.json({
      success: true,
      data: {
        status: "ok",
        database: "connected",
        environment: process.env.NODE_ENV ?? "development",
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error("[health] database check failed:", error);
    next(
      new AppError({
        statusCode: 503,
        code: "SERVICE_UNAVAILABLE",
        message: "Database connectivity check failed",
      })
    );
  }
});
