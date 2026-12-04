import { Link, useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';

import { paths } from '../../routes/paths';
import {
  useGetCustomerOrderRequestOptionsQuery,
  useGetCustomerOrderRequestsQuery,
} from '../../services/customerOrderRequestsApi';
import { formatDate, formatMoney } from '../../lib/format';
import { CUSTOMER_PRIMARY_BUTTON } from './customerButtons';
import { CustomerPagination } from './CustomerPagination';
import { RequestStatusPill } from './RequestStatusPill';
import { showRequestsSection } from './customerRequestPresentation';

const PAGE_SIZE = 5;

function parseRequestPage(sp: URLSearchParams): number {
  const raw = Number(sp.get('rpage'));
  return Number.isInteger(raw) && raw > 0 ? raw : 1;
}

/**
 * "Your requests" on My Orders (OR.6, page_structure §34 / §51.3).
 *
 * The "New request" action appears only when the customer can submit
 * (options.enabled). Existing requests stay listed after the switch is turned
 * off. The section is hidden entirely when neither applies, so customers
 * without the feature see My Orders exactly as before. Paging uses its own
 * `rpage` URL parameter, independent of the orders list `page`.
 */
export function CustomerRequestsSection() {
  const [sp, setSp] = useSearchParams();
  const page = parseRequestPage(sp);
  const options = useGetCustomerOrderRequestOptionsQuery();
  const list = useGetCustomerOrderRequestsQuery({ page, limit: PAGE_SIZE });

  const enabled = options.data?.enabled ?? false;
  const total = list.data?.meta.total;
  if (options.isLoading || list.isLoading) return null;
  if (!showRequestsSection(enabled, total)) return null;

  const items = list.data?.items ?? [];
  const meta = list.data?.meta;

  const setPage = (next: number) => {
    const nextSp = new URLSearchParams(sp);
    if (next <= 1) nextSp.delete('rpage');
    else nextSp.set('rpage', String(next));
    setSp(nextSp, { replace: true });
  };

  return (
    <section aria-labelledby="customer-requests-heading" className="rounded-2xl border border-sd-line bg-card p-5 shadow-sd-card">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="customer-requests-heading" className="font-sd-display text-lg font-bold text-sd-ink">
            Your requests
          </h2>
          <p className="text-sm text-sd-text-2">
            Orders you asked us to create. We review each one and turn it into an order.
          </p>
        </div>
        {enabled && (
          <Link to={paths.customer.requestNew} className={CUSTOMER_PRIMARY_BUTTON}>
            <Plus aria-hidden="true" />
            New request
          </Link>
        )}
      </div>

      {list.isError ? (
        <p className="mt-4 text-sm text-danger-700">
          Your requests could not be loaded.{' '}
          <button type="button" className="font-semibold underline" onClick={() => void list.refetch()}>
            Try again
          </button>
        </p>
      ) : items.length === 0 ? (
        <p className="mt-4 text-sm text-sd-text-2">No requests yet.</p>
      ) : (
        <ul className="mt-4 divide-y divide-sd-line-subtle">
          {items.map((r) => (
            <li key={r.id}>
              <Link
                to={paths.customer.requestDetail(r.id)}
                className="-mx-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[10px] px-2 py-3 hover:bg-sd-sunken"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-sd-ink">{r.receiver.name}</span>
                  <span className="block text-xs text-sd-text-2">
                    {r.requestNumber} · {r.receiver.area.name} · sent {formatDate(r.submittedAt)}
                  </span>
                </span>
                <span className="text-sm font-semibold tabular-nums text-sd-ink">{formatMoney(r.orderAmount)}</span>
                <RequestStatusPill status={r.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}

      {meta && meta.totalPages > 1 && (
        <CustomerPagination
          className="mt-4"
          page={meta.page}
          totalPages={meta.totalPages}
          total={meta.total}
          noun={meta.total === 1 ? 'request' : 'requests'}
          onPageChange={setPage}
          tone="brand"
        />
      )}
    </section>
  );
}
