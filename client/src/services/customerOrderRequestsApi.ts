import { api } from './api';
import { cleanParams } from './queryParams';
import { unwrapData, unwrapList } from './unwrap';
import type { ApiListResponse, ApiSuccessResponse, Paginated, PaginationParams } from './apiTypes';
import type { OrderRequestBase, OrderRequestStatus } from './domain.types';

/**
 * Customer Order Requests — the Customer Portal side (OR.6; backend OR.3).
 * Self-scoped: every URL is under /customer/me, the customer is always the
 * logged-in account. A request is not an order; nothing here touches orders.
 */

export type CustomerOrderRequest = OrderRequestBase;

export interface CustomerOrderRequestOptions {
  /** True only for an active customer whose switch is on. */
  enabled: boolean;
  /** Active areas for the receiver area select (empty when not enabled). */
  areas: Array<{ id: string; name: string }>;
}

export interface ListCustomerOrderRequestsParams extends PaginationParams {
  status?: OrderRequestStatus;
}

/** Body of POST /customer/me/order-requests (money stays a string). */
export interface CreateCustomerOrderRequestBody {
  receiverName: string;
  receiverPhone: string;
  receiverAltPhone?: string;
  receiverAreaId: string;
  receiverAddress: string;
  receiverBuildingFloor?: string;
  receiverMapLink?: string;
  receiverInstructions?: string;
  description: string;
  packageCount?: number;
  packageNotes?: string;
  orderAmount: string;
  parcelIntakePreference: 'ALREADY_AT_COMPANY' | 'DRIVER_COLLECTION';
  customerNotes?: string;
}

export const customerOrderRequestsApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getCustomerOrderRequestOptions: builder.query<CustomerOrderRequestOptions, void>({
      query: () => ({ url: '/customer/me/order-request-options' }),
      transformResponse: (r: ApiSuccessResponse<CustomerOrderRequestOptions>) => unwrapData(r),
      providesTags: [{ type: 'CustomerOrderRequest', id: 'OPTIONS' }],
    }),

    getCustomerOrderRequests: builder.query<Paginated<CustomerOrderRequest>, ListCustomerOrderRequestsParams | void>({
      query: (params) => ({ url: '/customer/me/order-requests', params: cleanParams({ ...(params ?? {}) }) }),
      transformResponse: (r: ApiListResponse<CustomerOrderRequest>) => unwrapList(r),
      providesTags: (result) => [
        { type: 'CustomerOrderRequest', id: 'LIST' },
        ...(result?.items ?? []).map((r) => ({ type: 'CustomerOrderRequest' as const, id: r.id })),
      ],
    }),

    getCustomerOrderRequest: builder.query<CustomerOrderRequest, string>({
      query: (id) => ({ url: `/customer/me/order-requests/${id}` }),
      transformResponse: (r: ApiSuccessResponse<CustomerOrderRequest>) => unwrapData(r),
      providesTags: (_res, _err, id) => [{ type: 'CustomerOrderRequest', id }],
    }),

    createCustomerOrderRequest: builder.mutation<CustomerOrderRequest, CreateCustomerOrderRequestBody>({
      query: (body) => ({ url: '/customer/me/order-requests', method: 'POST', body }),
      transformResponse: (r: ApiSuccessResponse<CustomerOrderRequest>) => unwrapData(r),
      invalidatesTags: [{ type: 'CustomerOrderRequest', id: 'LIST' }],
    }),

    cancelCustomerOrderRequest: builder.mutation<CustomerOrderRequest, string>({
      query: (id) => ({ url: `/customer/me/order-requests/${id}/cancel`, method: 'POST' }),
      transformResponse: (r: ApiSuccessResponse<CustomerOrderRequest>) => unwrapData(r),
      // Also on failure: a 409 means it changed meanwhile — refetch the truth.
      invalidatesTags: (_res, _err, id) => [
        { type: 'CustomerOrderRequest', id },
        { type: 'CustomerOrderRequest', id: 'LIST' },
      ],
    }),
  }),
});

export const {
  useGetCustomerOrderRequestOptionsQuery,
  useGetCustomerOrderRequestsQuery,
  useGetCustomerOrderRequestQuery,
  useCreateCustomerOrderRequestMutation,
  useCancelCustomerOrderRequestMutation,
} = customerOrderRequestsApi;
