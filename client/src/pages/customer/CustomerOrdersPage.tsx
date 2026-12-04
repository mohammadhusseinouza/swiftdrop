import { useId, useMemo, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LayoutGrid, Package, SearchX, Table2 } from 'lucide-react';

import { useGetCustomerOrdersQuery } from '../../services/customerOrdersApi';
import { useGetCustomerDashboardQuery } from '../../services/customerDashboardApi';
import { getApiErrorMessage, type UnknownApiError } from '../../services/apiError';
import type { CustomerOrderView } from '../../services/domain.types';

import { LoadingState } from '../../components/feedback/LoadingState';
import { EmptyState } from '../../components/feedback/EmptyState';
import { ErrorState } from '../../components/feedback/ErrorState';
import { CustomerPageHeader } from '../../components/customer/CustomerPageHeader';
import { CustomerHero } from '../../components/customer/CustomerHero';
import { SegmentedTabs } from '../../components/customer/SegmentedTabs';
import { CustomerPagination } from '../../components/customer/CustomerPagination';
import { CustomerOrderCard } from '../../components/customer/CustomerOrderCard';
import { CustomerOrdersTable } from '../../components/customer/CustomerOrdersTable';
import { CustomerRequestsSection } from '../../components/customer/CustomerRequestsSection';
import { SearchInput } from '../../components/filters/SearchInput';
import { cn } from '../../components/ui/cn';
import { useUrlSearchQuery } from '../../lib/useUrlSearchQuery';
import { holidayCopy } from '../../components/seasonal/holidayCopy';
import { isHolidayTheme } from '../../lib/seasonalTheme';
import {
  getCustomerOrderTabCounts,
  getCustomerOrdersHeroLead,
} from '../../components/customer/customerOrderPresentation';

const VIEW_TABS: ReadonlyArray<{ id: CustomerOrderView; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'delivered', label: 'Delivered' },
];

const VIEW_IDS = new Set<string>(VIEW_TABS.map((t) => t.id));

const EMPTY_COPY: Record<CustomerOrderView, { title: string; description: string }> = {
  all: {
    title: 'No orders yet.',
    description: 'Orders created for you will appear here.',
  },
  active: {
    title: 'No active orders.',
    description: 'Orders still in progress will appear here.',
  },
  delivered: {
    title: 'No delivered orders yet.',
    description: 'Orders delivered to the receiver will appear here.',
  },
};

function parseView(sp: URLSearchParams): CustomerOrderView {
  const raw = sp.get('view');
  return raw && VIEW_IDS.has(raw) ? (raw as CustomerOrderView) : 'all';
}
type OrdersLayout = 'cards' | 'table';
function parseLayout(sp: URLSearchParams): OrdersLayout {
  return sp.get('layout') === 'table' ? 'table' : 'cards';
}

function parsePage(sp: URLSearchParams): number {
  const raw = Number(sp.get('page'));
  return Number.isInteger(raw) && raw > 0 ? raw : 1;
}

/**
 * /customer/orders — My Orders (Customer Portal Redesign Step 3, handoff §3.2).
 *
 * READ-ONLY self-scoped list from GET /api/v1/customer/me/orders. `view` and
 * `page` live in the URL exactly as before (All drops `view`; changing view
 * resets `page`). Tab counts never come from the current page: Active /
 * Delivered from the cached self-scoped dashboard summary, All from the All
 * list's own `meta.total` (see getCustomerOrderTabCounts).
 *
 * Brand look (docs/brand-theme/brand-theme-handoff.md §4.2): the header and
 * the tabs live in the charcoal hero band; the hero lead uses the same cached
 * dashboard counts and is omitted until they are loaded.
 *
 * Search (`?q=`) is server-side over the Customer's own orders and composes
 * with the view tab; `?layout=table` switches the cards to a compact table.
 * Tab counts stay the unfiltered totals.
 */
export default function CustomerOrdersPage() {
  const [sp, setSp] = useSearchParams();
  const view = parseView(sp);
  const page = parsePage(sp);
  const layout = parseLayout(sp);
  const panelId = useId();
  const { input: searchInput, setInput: setSearchInput, search } = useUrlSearchQuery(sp, setSp);

  const params = useMemo(() => ({ page, view, search }), [page, view, search]);
  const query = useGetCustomerOrdersQuery(params);
  const summary = useGetCustomerDashboardQuery();
  const orders = query.data?.items ?? [];
  const meta = query.data?.meta;

  const heroLead = getCustomerOrdersHeroLead(summary.data);
  // The All count comes from the All list's own total — not while a search
  // narrows that list.
  const counts = getCustomerOrderTabCounts({
    view,
    currentTotal: search ? undefined : query.currentData?.meta.total,
    summary: summary.data,
  });

  const selectView = (id: CustomerOrderView) => {
    const next = new URLSearchParams(sp);
    if (id === 'all') next.delete('view');
    else next.set('view', id);
    next.delete('page');
    setSp(next);
  };
  const selectLayout = (next: OrdersLayout) => {
    const nextSp = new URLSearchParams(sp);
    if (next === 'cards') nextSp.delete('layout');
    else nextSp.set('layout', next);
    setSp(nextSp, { replace: true });
  };
  const setPage = (next: number) => {
    const nextSp = new URLSearchParams(sp);
    if (next <= 1) nextSp.delete('page');
    else nextSp.set('page', String(next));
    setSp(nextSp);
  };

  // Holiday theme only: the holidayCopy headline overrides the brand one
  // (handoff §5). Off: nothing is spread, so the brand headline stays exactly.
  const holidayHeading = isHolidayTheme() ? holidayCopy.orders : undefined;

  return (
    <div className="flex flex-col gap-7">
      <CustomerHero>
        <CustomerPageHeader
          tone="dark"
          eyebrow="My orders"
          title="Every parcel,"
          highlight="at a glance."
          {...holidayHeading}
          lead={heroLead ?? undefined}
          action={
            <SegmentedTabs
              tone="dark"
              label="Order view"
              panelId={panelId}
              value={view}
              onChange={selectView}
              items={VIEW_TABS.map((t) => ({ value: t.id, label: t.label, count: counts[t.id] }))}
            />
          }
        />
      </CustomerHero>

      {/* OR.6 — order requests; renders nothing for customers without the feature. */}
      <CustomerRequestsSection />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchInput
          value={searchInput}
          onChange={setSearchInput}
          label="Search your orders"
          placeholder="Search by order number, tracking code, receiver or phone"
          size="lg"
          className="min-w-0 flex-1"
        />
        <div role="group" aria-label="Layout" className="inline-flex shrink-0 self-start rounded-[10px] border border-sd-line bg-card p-1 sm:self-auto">
          <LayoutButton active={layout === 'cards'} onClick={() => selectLayout('cards')} icon={<LayoutGrid />} label="Cards" />
          <LayoutButton active={layout === 'table'} onClick={() => selectLayout('table')} icon={<Table2 />} label="Table" />
        </div>
      </div>

      <div id={panelId} role="tabpanel" aria-label={`${VIEW_TABS.find((t) => t.id === view)?.label} orders`}>
        {query.isLoading ? (
          <StatePanel>
            <LoadingState className="py-16" label="Loading your orders…" />
          </StatePanel>
        ) : query.isError ? (
          <StatePanel>
            <ErrorState
              className="py-16"
              message={getApiErrorMessage(query.error as UnknownApiError)}
              onRetry={() => void query.refetch()}
            />
          </StatePanel>
        ) : orders.length === 0 && search ? (
          <StatePanel>
            <EmptyState
              className="py-16"
              icon={<SearchX />}
              title="No matching orders."
              description={`Nothing matches “${search}”. Check the spelling or clear the search.`}
            />
          </StatePanel>
        ) : orders.length === 0 ? (
          <StatePanel>
            <EmptyState
              className="py-16"
              icon={<Package />}
              title={EMPTY_COPY[view].title}
              description={EMPTY_COPY[view].description}
            />
          </StatePanel>
        ) : (
          <div className="flex flex-col gap-6">
            {layout === 'table' ? (
              <CustomerOrdersTable orders={orders} />
            ) : (
              <ul className="sd-stagger grid grid-cols-[repeat(auto-fill,minmax(min(100%,520px),1fr))] gap-5">
                {orders.map((order) => (
                  <li key={order.id} className="min-w-0">
                    <CustomerOrderCard order={order} />
                  </li>
                ))}
              </ul>
            )}

            {meta && meta.totalPages > 1 && (
              <CustomerPagination
                page={meta.page}
                totalPages={meta.totalPages}
                total={meta.total}
                noun={meta.total === 1 ? 'order' : 'orders'}
                onPageChange={setPage}
                tone="brand"
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function StatePanel({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-sd-line bg-card shadow-sd-card">{children}</div>;
}

function LayoutButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-[7px] px-3 text-[0.8125rem] font-semibold transition-colors [&_svg]:size-4',
        active ? 'bg-sd-ink text-white' : 'text-sd-text-2 hover:bg-sd-sunken',
      )}
    >
      {icon}
      {label}
    </button>
  );
}
