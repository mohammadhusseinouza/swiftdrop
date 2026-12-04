import { NextFunction, Request, RequestHandler, Response } from "express";
import { AppError } from "../../shared/errors/app-error";
import type { ApiListResponse, ApiSuccessResponse } from "../../shared/types/api-response";
import { assertCanAssignDriversOnCreate } from "../orders/order.controller";
import type { OrderCreateFoundationInput } from "../orders/order-create.schema";
import {
  convertOrderRequest,
  countPendingOrderRequests,
  getOrderRequest,
  getOrderRequestCustomerId,
  listOrderRequests,
  rejectOrderRequest,
} from "./order-request.service";
import type { ListManagementOrderRequestsQuery, RejectOrderRequestInput } from "./order-request.schema";
import type { ConvertOrderRequestResult, ManagementOrderRequest } from "./order-request.types";

export const listOrderRequestsController: RequestHandler<
  Record<string, never>,
  ApiListResponse<ManagementOrderRequest>
> = async (req, res, next) => {
  try {
    const query = req.query as unknown as ListManagementOrderRequestsQuery;
    const { items, total } = await listOrderRequests(query);
    res.json({
      success: true,
      data: items,
      meta: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) },
    });
  } catch (error) {
    next(error);
  }
};

export const countPendingOrderRequestsController: RequestHandler<
  Record<string, never>,
  ApiSuccessResponse<{ pending: number }>
> = async (_req, res, next) => {
  try {
    res.json({ success: true, data: await countPendingOrderRequests() });
  } catch (error) {
    next(error);
  }
};

export const getOrderRequestController: RequestHandler<
  { id: string },
  ApiSuccessResponse<ManagementOrderRequest>
> = async (req, res, next) => {
  try {
    res.json({ success: true, data: await getOrderRequest(req.params.id) });
  } catch (error) {
    next(error);
  }
};

export const rejectOrderRequestController: RequestHandler<
  { id: string },
  ApiSuccessResponse<ManagementOrderRequest>,
  RejectOrderRequestInput
> = async (req, res, next) => {
  try {
    if (!req.actor) {
      throw new AppError({ statusCode: 401, code: "UNAUTHORIZED", message: "Authentication required" });
    }
    res.json({ success: true, data: await rejectOrderRequest(req.params.id, req.body, req.actor.userId) });
  } catch (error) {
    next(error);
  }
};

// Runs BEFORE the Create Order body validation: the order's customer is always
// the request's customer. Any customerId the client sent is overwritten.
export async function forceRequestCustomerId(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const customerId = await getOrderRequestCustomerId(String(req.params.id));
    const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
    req.body = { ...body, customerId };
    next();
  } catch (error) {
    next(error);
  }
}

export const convertOrderRequestController: RequestHandler<
  { id: string },
  ApiSuccessResponse<ConvertOrderRequestResult>,
  OrderCreateFoundationInput
> = async (req, res, next) => {
  try {
    if (!req.actor) {
      throw new AppError({ statusCode: 401, code: "UNAUTHORIZED", message: "Authentication required" });
    }
    assertCanAssignDriversOnCreate(req.actor, req.body);
    const result = await convertOrderRequest(req.params.id, req.body, req.actor.userId);
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};
