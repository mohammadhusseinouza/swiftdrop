import { api } from './api';
import { cleanParams } from './queryParams';
import { unwrapData, unwrapList } from './unwrap';
import type {
  ApiListResponse,
  ApiSuccessResponse,
  Paginated,
  PaginationParams,
} from './apiTypes';
import type {
  CustomerDetail,
  CustomerOrderTotals,
  CustomerReceiverSuggestion,
  CustomerSummary,
} from './domain.types';

/**
 * Customers (Phase 5.1). Backend: server/src/modules/customers.
 * Note: the backend exposes NO `/customers/:id/orders` route — a customer's
 * orders are fetched via `getOrders({ customerId })` in ordersApi.
 *
 * A customer mutation does NOT invalidate Order caches: order receiver data
 * is an immutable snapshot (CLAUDE.md §11), and a customer's name change does
 * not retro-edit historical orders.
 */

export interface ListCustomersParams extends PaginationParams {
  search?: string;
  isActive?: boolean;
  areaId?: string;
  hasPortalAccount?: boolean;
}

export interface CreateCustomerRequest {
  name: string;
  primaryPhone: string;
  secondaryPhone?: string;
  email?: string;
  defaultAddress?: string;
  defaultAreaId?: string;
  notes?: string;
  /** Optional Customer Portal password — creates the linked CUSTOMER login (requires email). */
  portalPassword?: string;
}

export interface UpdateCustomerRequest {
  name?: string;
  primaryPhone?: string;
  secondaryPhone?: string | null;
  email?: string | null;
  defaultAddress?: string | null;
  defaultAreaId?: string | null;
  notes?: string | null;
  isActive?: boolean;
  /** Customer Order Requests switch (customers.update; audited server-side). */
  orderRequestsEnabled?: boolean;
  /** No portal account -> grants one; existing account -> new password. Omit to keep the current one. */
  portalPassword?: string;
}

export interface ListCustomerReceiversParams {
  customerId: string;
  search?: string;
  /** Server default 8, max 20. */
  limit?: number;
}

export const customersApi = api.injectEndpoints({
  endpoints: (builder) => ({
    getCustomers: builder.query<
      Paginated<CustomerSummary>,
      ListCustomersParams | void
    >({
      query: (params) => ({
        url: '/customers',
        params: cleanParams({ ...(params ?? {}) }),
      }),
      transformResponse: (r: ApiListResponse<CustomerSummary>) => unwrapList(r),
      providesTags: [{ type: 'Customer', id: 'LIST' }],
    }),

    getCustomer: builder.query<CustomerDetail, string>({
      query: (id) => ({ url: `/customers/${id}` }),
      transformResponse: (r: ApiSuccessResponse<CustomerDetail>) =>
        unwrapData(r),
      providesTags: (_res, _err, id) => [{ type: 'Customer', id }],
    }),

    /**
     * System-wide active / delivered order counts for the Customers page
     * summary cards. Never affected by list search / filters / page. Order
     * mutations invalidate `Order/LIST`, so the counts refresh with them.
     */
    getCustomerOrderTotals: builder.query<CustomerOrderTotals, void>({
      query: () => ({ url: '/customers/totals' }),
      transformResponse: (r: ApiSuccessResponse<CustomerOrderTotals>) =>
        unwrapData(r),
      providesTags: [
        { type: 'Customer', id: 'LIST' },
        { type: 'Order', id: 'LIST' },
      ],
    }),

    /**
     * Saved receivers of ONE customer for the Create / Edit Order receiver
     * autocomplete — filtered and bounded server-side. Receivers are saved
     * only by order create / edit, which invalidate this tag.
     */
    getCustomerReceivers: builder.query<
      CustomerReceiverSuggestion[],
      ListCustomerReceiversParams
    >({
      query: ({ customerId, ...params }) => ({
        url: `/customers/${customerId}/receivers`,
        params: cleanParams({ ...params }),
      }),
      transformResponse: (r: ApiListResponse<CustomerReceiverSuggestion>) =>
        unwrapList(r).items,
      providesTags: (_res, _err, { customerId }) => [
        { type: 'CustomerReceiver', id: customerId },
      ],
    }),

    createCustomer: builder.mutation<CustomerDetail, CreateCustomerRequest>({
      query: (body) => ({ url: '/customers', method: 'POST', body }),
      transformResponse: (r: ApiSuccessResponse<CustomerDetail>) =>
        unwrapData(r),
      invalidatesTags: [{ type: 'Customer', id: 'LIST' }],
    }),

    updateCustomer: builder.mutation<
      CustomerDetail,
      { id: string; body: UpdateCustomerRequest }
    >({
      query: ({ id, body }) => ({
        url: `/customers/${id}`,
        method: 'PATCH',
        body,
      }),
      transformResponse: (r: ApiSuccessResponse<CustomerDetail>) =>
        unwrapData(r),
      invalidatesTags: (_res, _err, { id }) => [
        { type: 'Customer', id },
        { type: 'Customer', id: 'LIST' },
        // Request rows show the customer's switch / active state.
        'OrderRequest',
      ],
    }),
  }),
});

export const {
  useGetCustomersQuery,
  useGetCustomerQuery,
  useGetCustomerOrderTotalsQuery,
  useGetCustomerReceiversQuery,
  useCreateCustomerMutation,
  useUpdateCustomerMutation,
} = customersApi;
