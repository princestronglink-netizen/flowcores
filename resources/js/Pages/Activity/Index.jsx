import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import PageHeading from '@/Components/PageHeading';
import PageCard from '@/Components/PageCard';
import Pagination from '@/Components/ui/Pagination';
import useServerFilters from '@/Hooks/useServerFilters';
import { FilterBar, SearchBox, EmptyState } from '@/Components/Index';
import { Button } from '@/Components/ui/Button';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/Components/ui/table';
import { Head } from '@inertiajs/react';
import { useState } from 'react';

// 16px text + 44px height on phones: no iOS zoom, easy to tap.
const fieldCls =
    'h-11 w-full rounded-md border border-slate-200 bg-white px-2 text-base text-slate-700 sm:h-9 sm:w-auto sm:text-sm';

const when = (v) => new Date(v).toLocaleString();

function Details({ properties }) {
    const [open, setOpen] = useState(false);

    if (!properties || Object.keys(properties).length === 0) {
        return <span className="text-slate-400">—</span>;
    }

    return (
        <div className="min-w-0">
            <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                aria-expanded={open}
                className="inline-flex min-h-11 items-center text-xs font-medium text-[#667292] hover:underline sm:min-h-0"
            >
                {open ? 'Hide' : 'View details'}
            </button>
            {open && (
                <pre className="mt-1 max-h-72 max-w-full overflow-auto rounded bg-slate-50 p-2 text-xs text-slate-700 md:max-w-md">
                    {JSON.stringify(properties, null, 2)}
                </pre>
            )}
        </div>
    );
}

function EventPill({ event }) {
    return (
        <span className="inline-block rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
            {event}
        </span>
    );
}

export default function Index({ logs: paginator, events, users, filters: initialFilters }) {
    const [filters, setFilter] = useServerFilters(route('activity-logs.index'), initialFilters);
    const rows = paginator.data;

    const hasFilters = Boolean(filters.search || filters.event || filters.user || filters.from || filters.to);
    const clearFilters = () => ['search', 'event', 'user', 'from', 'to'].forEach((k) => setFilter(k, ''));

    return (
        <AuthenticatedLayout
            header={<PageHeading title="Activity log" subtitle="Who did what, and when." />}
        >
            <Head title="Activity log" />

            <PageCard>
                <div className="p-3 sm:p-5">
                    <FilterBar>
                        <SearchBox
                            value={filters.search}
                            onChange={(v) => setFilter('search', v)}
                            placeholder="Search activity"
                            label="Search activity"
                        />
                        <select
                            aria-label="Filter by event"
                            className={fieldCls}
                            value={filters.event ?? ''}
                            onChange={(e) => setFilter('event', e.target.value)}
                        >
                            <option value="">All events</option>
                            {events.map((ev) => (
                                <option key={ev} value={ev}>{ev}</option>
                            ))}
                        </select>
                        <select
                            aria-label="Filter by user"
                            className={fieldCls}
                            value={filters.user ?? ''}
                            onChange={(e) => setFilter('user', e.target.value)}
                        >
                            <option value="">All users</option>
                            {users.map((u) => (
                                <option key={u.id} value={u.id}>{u.name}</option>
                            ))}
                        </select>

                        {/* From / To side by side on phones, with visible labels */}
                        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
                            <label className="min-w-0 text-xs text-slate-500">
                                <span className="mb-1 block sm:sr-only">From</span>
                                <input
                                    type="date"
                                    aria-label="From date"
                                    className={fieldCls}
                                    value={filters.from ?? ''}
                                    onChange={(e) => setFilter('from', e.target.value)}
                                />
                            </label>
                            <label className="min-w-0 text-xs text-slate-500">
                                <span className="mb-1 block sm:sr-only">To</span>
                                <input
                                    type="date"
                                    aria-label="To date"
                                    className={fieldCls}
                                    value={filters.to ?? ''}
                                    onChange={(e) => setFilter('to', e.target.value)}
                                />
                            </label>
                        </div>

                        {hasFilters && (
                            <Button variant="ghost" onClick={clearFilters} className="min-h-11 w-full sm:min-h-0 sm:w-auto">
                                Clear filters
                            </Button>
                        )}
                    </FilterBar>

                    {/* ---------- Phones & small tablets: one card per entry ---------- */}
                    <div className="md:hidden">
                        {rows.length === 0 ? (
                            <div className="rounded-xl border border-slate-200 bg-white py-6">
                                <EmptyState title="No activity found" hint="Try different filters." />
                            </div>
                        ) : (
                            <ul className="space-y-3">
                                {rows.map((l) => (
                                    <li key={l.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <EventPill event={l.event} />
                                            <time className="text-xs text-slate-500" dateTime={l.created_at}>
                                                {when(l.created_at)}
                                            </time>
                                        </div>

                                        <p className="mt-2 break-words text-sm text-slate-900">{l.description}</p>

                                        <p className="mt-1 text-xs text-slate-500">by {l.user_name ?? 'System'}</p>

                                        {l.properties && Object.keys(l.properties).length > 0 && (
                                            <div className="mt-1 border-t border-slate-100 pt-1">
                                                <Details properties={l.properties} />
                                            </div>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    {/* ---------- md and up: the table (scrolls sideways instead of breaking the page) ---------- */}
                    <div className="hidden overflow-x-auto md:block">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>When</TableHead>
                                    <TableHead>User</TableHead>
                                    <TableHead>Event</TableHead>
                                    <TableHead>Description</TableHead>
                                    <TableHead>Details</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {rows.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={5}>
                                            <EmptyState title="No activity found" hint="Try different filters." />
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    rows.map((l) => (
                                        <TableRow key={l.id}>
                                            <TableCell className="whitespace-nowrap text-xs text-slate-500">
                                                {when(l.created_at)}
                                            </TableCell>
                                            <TableCell>{l.user_name ?? 'System'}</TableCell>
                                            <TableCell><EventPill event={l.event} /></TableCell>
                                            <TableCell>{l.description}</TableCell>
                                            <TableCell><Details properties={l.properties} /></TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </div>

                    <Pagination paginator={paginator} onPerPageChange={(n) => setFilter('per_page', n)} />
                </div>
            </PageCard>
        </AuthenticatedLayout>
    );
}