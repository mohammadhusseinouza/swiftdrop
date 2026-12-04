import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { paths } from '../../../routes/paths';
import { useGetOrderRequestsQuery } from '../../../services/orderRequestsApi';
import type { ManagementOrderRequest, OrderRequestStatus } from '../../../services/domain.types';
import { getApiErrorMessage, type UnknownApiError } from '../../../services/apiError';
import { formatDateTime, formatMoney } from '../../../lib/format';
import { MD_QUERY, useMediaQuery } from '../../../lib/useMediaQuery';
import { useDebouncedValue } from '../../../lib/useDebouncedValue';

import { PageHeader } from '../../../components/data-display/PageHeader';
import { DataTable, type DataTableColumn } from '../../../components/data-display/DataTable';
import { Pagination } from '../../../components/data-display/Pagination';
import { SearchInput } from '../../../components/filters/SearchInput';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { LoadingState } from '../../../components/feedback/LoadingState';
import { EmptyState } from '../../../components/feedback/EmptyState';
import { ErrorState } from '../../../components/feedback/ErrorState';

import {
  ORDER_REQUEST_STATUS_FILTERS,
  ORDER_REQUEST_STATUS_LABEL,
  ORDER_REQUEST_STATUS_TONE,
  PICKUP_PREFERENCE_LABEL,
} from './orderRequestPresentation';

const PAGE_SIZE = 20;
const STATUS_VALUES = new Set<string>(['PENDING', 'CONVERTED', 'REJECTED', 'CANCELLED', '']);

/**
 * Order Requests queue (page_structure.md §51.1). orders.create only (route +
 * backend). Server-side filtering, search and pagination; oldest first so the
 * queue is worked in submission order. A request is not an order.
 */
export default function OrderRequestsListPage() {
  const navigate = useNavigate();
  const isDesktop = useMediaQuery(MD_QUERY);
  const [searchParams, setSearchParams] = useSearchParams();

  const rawStatus = searchParams.get('status');
  const status = (rawStatus !== null && STATUS_VALUES.has(rawStatus) ? rawStatus : 'PENDING') as
    | OrderRequestStatus
    | '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  const [searchInput, setSearchInput] = useState(searchParams.get('search') ?? '');
  const search = useDebouncedValue(searchInput, 300).trim();

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(patch)) {
      if (value === '' && key !== 'status') next.delete(key);
      else next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  // A new search starts from page 1.
  useEffect(() => {
    if ((searchParams.get('search') ?? '') !== search) update({ search, page: '1' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const query = useGetOrderRequestsQuery({
    status: status || undefined,
    search: search || undefined,
    page,
    limit: PAGE_SIZE,
  });
  const rows = query.data?.items ?? [];
  const meta = query.data?.meta;
  const filtersActive = search !== '' || status !== 'PENDING';

  const columns: DataTableColumn<ManagementOrderRequest>[] = useMemo(
    () => [
      {
        id: 'request',
        header: 'Request',
        cell: (r) => (
          <Link
            to={paths.management.orderRequestDetail(r.id)}
            className="font-medium text-brand-700 hover:underline"
            onClick={(e) => e.stopPropagation()}
          >
            {r.requestNumber}
          </Link>
        ),
      },
      {
        id: 'customer',
        header: 'Customer',
        cell: (r) => (
          <span className="text-ink">
            {r.customer.customerNumber} · {r.customer.name}
          </span>
        ),
      },
      {
        id: 'receiver',
        header: 'Receiver',
        cell: (r) => (
          <span>
            <span className="block text-ink">{r.receiver.name}</span>
            <span className="block text-xs text-ink-muted">{r.receiver.phone}</span>
          </span>
        ),
      },
      { id: 'area', header: 'Area', cell: (r) => r.receiver.area.name, hideBelow: 'lg' },
      {
        id: 'amount',
        header: 'Order amount',
        align: 'right',
        cell: (r) => <span className="tabular-nums">{formatMoney(r.orderAmount)}</span>,
      },
      {
        id: 'pickup',
        header: 'Pickup',
        cell: (r) => PICKUP_PREFERENCE_LABEL[r.parcelIntakePreference],
        hideBelow: 'xl',
      },
      { id: 'submitted', header: 'Submitted', cell: (r) => formatDateTime(r.submittedAt), hideBelow: 'lg' },
      {
        id: 'status',
        header: 'Status',
        cell: (r) => (
          <Badge tone={ORDER_REQUEST_STATUS_TONE[r.status]} dot>
            {ORDER_REQUEST_STATUS_LABEL[r.status]}
          </Badge>
        ),
      },
    ],
    [],
  );

  const clearAll = () => {
    setSearchInput('');
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        size="lg"
        title="Order Requests"
        description="Orders submitted by customers. Review each request, complete the order details and convert it, or reject it with a reason. A request is not an order until it is converted."
      />

      <Card flush className="space-y-4 p-4 sm:p-6">
        <SearchInput
          value={searchInput}
          onChange={setSearchInput}
          onClear={() => setSearchInput('')}
          size="lg"
          placeholder="Search by request number, receiver name or phone, or customer…"
          className="w-full"
        />
        <div role="tablist" aria-label="Request status" className="flex flex-wrap gap-2">
          {ORDER_REQUEST_STATUS_FILTERS.map((f) => {
            const selected = status === f.value;
            return (
              <button
                key={f.value || 'ALL'}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => update({ status: f.value, page: '1' })}
                className={
                  selected
                    ? 'rounded-full border border-brand-600 bg-brand-50 px-3 py-1 text-sm font-medium text-brand-700'
                    : 'rounded-full border border-line bg-card px-3 py-1 text-sm text-ink-muted hover:text-ink'
                }
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </Card>

      {query.isLoading ? (
        <Card flush>
          <LoadingState className="py-16" />
        </Card>
      ) : query.isError ? (
        <Card flush>
          <ErrorState
            className="py-16"
            message={getApiErrorMessage(query.error as UnknownApiError)}
            onRetry={() => void query.refetch()}
          />
        </Card>
      ) : rows.length === 0 ? (
        <Card flush>
          {filtersActive ? (
            <EmptyState
              className="py-16"
              title="No requests match these filters."
              description="Try another status or clear the search."
              action={
                <Button variant="secondary" size="sm" onClick={clearAll}>
                  Show pending requests
                </Button>
              }
            />
          ) : (
            <EmptyState
              className="py-16"
              title="No requests waiting for review."
              description="Requests customers submit from the Customer Portal appear here."
            />
          )}
        </Card>
      ) : isDesktop ? (
        <Card flush>
          <DataTable
            columns={columns}
            rows={rows}
            getRowId={(r) => r.id}
            caption="Order requests"
            loading={query.isFetching}
            onRowClick={(r) => navigate(paths.management.orderRequestDetail(r.id))}
          />
        </Card>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id}>
              <Link
                to={paths.management.orderRequestDetail(r.id)}
                className="block rounded-card border border-line bg-card p-4 hover:border-brand-300"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-medium text-ink">{r.requestNumber}</span>
                  <Badge tone={ORDER_REQUEST_STATUS_TONE[r.status]} dot>
                    {ORDER_REQUEST_STATUS_LABEL[r.status]}
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-ink">{r.customer.name}</p>
                <p className="text-sm text-ink-muted">
                  {r.receiver.name} · {r.receiver.phone} · {r.receiver.area.name}
                </p>
                <div className="mt-2 flex items-center justify-between text-sm">
                  <span className="text-ink-muted">{formatDateTime(r.submittedAt)}</span>
                  <span className="font-medium tabular-nums text-ink">{formatMoney(r.orderAmount)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {meta && meta.totalPages > 1 && (
        <Pagination
          page={page}
          totalPages={meta.totalPages}
          total={meta.total}
          onPageChange={(p) => update({ page: String(p) })}
        />
      )}
      {meta && rows.length > 0 && (
        <p className="sr-only" aria-live="polite">
          Showing {rows.length} of {meta.total} requests.
        </p>
      )}
    </div>
  );
}
