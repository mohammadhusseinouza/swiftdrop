import { Router } from "express";
import { authenticate } from "../../middleware/authenticate";
import { authorize } from "../../middleware/authorize";
import { validate } from "../../middleware/validate";
import { OrderCreateFoundationSchema } from "../orders/order-create.schema";
import {
  ListManagementOrderRequestsQuerySchema,
  ManagementOrderRequestIdParamSchema,
  RejectOrderRequestSchema,
} from "./order-request.schema";
import {
  convertOrderRequestController,
  countPendingOrderRequestsController,
  forceRequestCustomerId,
  getOrderRequestController,
  listOrderRequestsController,
  rejectOrderRequestController,
} from "./order-request.controller";

// ============================================================
// OR.4 — Customer Order Requests, Management side. Mounted at
// /api/v1/order-requests. Every endpoint: authenticate -> authorize
// ("orders.create") (requirements §57.8). Converting with a driver also needs
// orders.assign (checked in the controller, same rule as POST /orders).
// ============================================================
export const orderRequestRouter = Router();

const guards = [authenticate, authorize("orders.create")];

orderRequestRouter.get("/", ...guards, validate({ query: ListManagementOrderRequestsQuerySchema }), listOrderRequestsController);

// Static path before "/:id".
orderRequestRouter.get("/pending-count", ...guards, countPendingOrderRequestsController);

orderRequestRouter.get(
  "/:id",
  ...guards,
  validate({ params: ManagementOrderRequestIdParamSchema }),
  getOrderRequestController
);

orderRequestRouter.post(
  "/:id/reject",
  ...guards,
  validate({ params: ManagementOrderRequestIdParamSchema, body: RejectOrderRequestSchema }),
  rejectOrderRequestController
);

orderRequestRouter.post(
  "/:id/convert",
  ...guards,
  validate({ params: ManagementOrderRequestIdParamSchema }),
  forceRequestCustomerId,
  validate({ body: OrderCreateFoundationSchema }),
  convertOrderRequestController
);
