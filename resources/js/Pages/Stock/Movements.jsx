import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import PageHeading from '@/Components/PageHeading';
import PageCard from '@/Components/PageCard';
import { Head, router } from '@inertiajs/react';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/Components/ui/table';
import { useState } from 'react';
import { reasonLabel } from '@/Components/Pipeline/returnReasons';

const TYPE_STYLES = {
    opening: 'bg-slate-100 text-slate-700',
    stock_in: 'bg-teal-100 text-teal-700',
    delivery: 'bg-red-100 text-red-700',
    return: 'bg-emerald-100 text-emerald-700',
    write_off: 'bg-amber-100 text-amber-700',
    adjustment: 'bg-sky-100 text-sky-700',
};

const ADJUST_LABELS = {
    received: 'Stock received',
    count_correction: 'Count correction',
};

const when = (v) => new Date(v).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

const variantLabel = (m) => {
    const v = m.variant;
    if (!v) return '—';
    const spec = [v.variation, v.unit_of_measure, v.size].filter(Boolean).join(' · ');
    return `${v.brand?.item?.item_name ?? 'Item'} — ${v.brand?.brand_name ?? ''}${spec ? ` (${spec})` : ''}`;
};

const detailsOf = (m, types) =>
    [m.transaction?.name ?? m.reference, m.reason && (ADJUST_LABELS[m.reason] ?? reasonLabel(m.reason)), m.note]
        .filter(Boolean)
        .join(' · ');

function TypePill({ m, types }) {
    return (
        <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${TYPE_STYLES[m.type] ?? 'bg-slate-100 text-slate-700'}`}>
            {types[m.type] ?? m.type}
        </span>
    );
}

export default function Movements({ movements, filters, types }) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [type, setType] = useState(filters.type ?? '');

    const apply = (next = {}) =>
        router.get(route('stock-movements.index'), { search, type, ...next }, { preserveState: true, replace: true });

    const clear = () => {
        setSearch('');
        setType('');
        router.get(route('stock-movements.index'), {}, { preserveState: true, replace: true });
    };

    // 16px text + 44px height on phones: no iOS zoom, easy to tap.
    const controlClass =
        'min-h-11 rounded-md border border-[#bccad6] px-3 py-2 text-base focus:border-[#667292] focus:outline-none focus:ring-2 focus:ring-[#8d9db6]/40 sm:min-h-0 sm:text-sm';

    const goTo = (url) => url && router.get(url, {}, { preserveState: true });
    const pageBtn =
        'min-h-11 flex-1 rounded-md border border-[#bccad6] px-4 text-sm font-medium text-[#667292] hover:bg-[#eef1f5] disabled:opacity-40 sm:hidden';

    return (
        <AuthenticatedLayout header={<PageHeading title="Stock Ledger" subtitle="Every change to stock, who made it and why." />}>
            <Head title="Stock Ledger" />

            <PageCard
                toolbar={
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            apply();
                        }}
                        className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:px-5"
                    >
                        <input
                            type="search"
                            aria-label="Search item or brand"
                            placeholder="Search item or brand"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className={`w-full sm:w-64 ${controlClass}`}
                        />
                        <select
                            aria-label="Filter by movement"
                            value={type}
                            onChange={(e) => {
                                setType(e.target.value);
                                apply({ type: e.target.value });
                            }}
                            className={`w-full sm:w-auto ${controlClass}`}
                        >
                            <option value="">All movements</option>
                            {Object.entries(types).map(([value, label]) => (
                                <option key={value} value={value}>{label}</option>
                            ))}
                        </select>
                        <div className="flex gap-2">
                            <button type="submit" className="min-h-11 flex-1 rounded-md bg-[#667292] px-4 py-2 text-sm font-medium text-white hover:bg-[#3a4157] sm:min-h-0 sm:flex-none sm:px-3">
                                Search
                            </button>
                            {(search || type) && (
                                <button type="button" onClick={clear} className="min-h-11 rounded-md px-3 text-sm font-medium text-[#667292] hover:underline sm:min-h-0">
                                    Clear
                                </button>
                            )}
                        </div>
                    </form>
                }
            >
                <div className="p-3 sm:p-5">
                    {movements.data.length === 0 ? (
                        <p className="py-8 text-center text-sm text-muted-foreground">No stock movements match your filters.</p>
                    ) : (
                        <>
                            {/* ---------- Phones & small tablets: one card per movement ---------- */}
                            <ul className="space-y-3 md:hidden">
                                {movements.data.map((m) => {
                                    const details = detailsOf(m, types);
                                    return (
                                        <li key={m.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                                            <div className="flex items-start justify-between gap-3">
                                                <p className="min-w-0 break-words text-sm font-semibold text-slate-900">{variantLabel(m)}</p>
                                                <div className="shrink-0 text-right">
                                                    <p className={`text-lg font-semibold tabular-nums ${m.quantity > 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                                                        {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                                                    </p>
                                                    {m.written_off > 0 && (
                                                        <p className="text-xs text-amber-700">{m.written_off} not restocked</p>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                                                <TypePill m={m} types={types} />
                                                <span className="text-xs tabular-nums text-slate-500">
                                                    Stock {m.stock_before} → {m.stock_after}
                                                </span>
                                            </div>

                                            {details && <p className="mt-2 break-words text-xs text-slate-600">{details}</p>}

                                            <p className="mt-2 text-xs text-slate-500">
                                                {when(m.created_at)}
                                                {m.user?.name && ` · by ${m.user.name}`}
                                            </p>
                                        </li>
                                    );
                                })}
                            </ul>

                            {/* ---------- md and up: the table ---------- */}
                            <div className="hidden overflow-x-auto md:block">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>When</TableHead>
                                            <TableHead>Item</TableHead>
                                            <TableHead>Movement</TableHead>
                                            <TableHead className="text-right">Change</TableHead>
                                            <TableHead className="text-right">Stock</TableHead>
                                            <TableHead>Details</TableHead>
                                            <TableHead>By</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {movements.data.map((m) => (
                                            <TableRow key={m.id}>
                                                <TableCell className="whitespace-nowrap text-xs">{when(m.created_at)}</TableCell>
                                                <TableCell className="font-medium">{variantLabel(m)}</TableCell>
                                                <TableCell><TypePill m={m} types={types} /></TableCell>
                                                <TableCell className="text-right font-semibold">
                                                    {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                                                    {m.written_off > 0 && (
                                                        <span className="block text-xs font-normal text-amber-700">{m.written_off} not restocked</span>
                                                    )}
                                                </TableCell>
                                                <TableCell className="whitespace-nowrap text-right text-xs text-muted-foreground">
                                                    {m.stock_before} → {m.stock_after}
                                                </TableCell>
                                                <TableCell className="text-xs text-muted-foreground">{detailsOf(m, types) || '—'}</TableCell>
                                                <TableCell className="text-xs">{m.user?.name ?? '—'}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        </>
                    )}

                    {movements.last_page > 1 && (
                        <>
                            {/* Phones: Previous / Next with the page number in between */}
                            <div className="mt-4 flex items-center gap-2 sm:hidden">
                                <button type="button" disabled={!movements.prev_page_url} onClick={() => goTo(movements.prev_page_url)} className={pageBtn}>
                                    Previous
                                </button>
                                <span className="shrink-0 text-xs text-slate-500">
                                    {movements.current_page} / {movements.last_page}
                                </span>
                                <button type="button" disabled={!movements.next_page_url} onClick={() => goTo(movements.next_page_url)} className={pageBtn}>
                                    Next
                                </button>
                            </div>

                            {/* sm and up: numbered links */}
                            <div className="mt-4 hidden flex-wrap justify-end gap-1 sm:flex">
                                {movements.links.map((l, i) => (
                                    <button
                                        key={i}
                                        type="button"
                                        disabled={!l.url}
                                        onClick={() => goTo(l.url)}
                                        className={`rounded-md border px-3 py-1.5 text-xs ${
                                            l.active ? 'border-[#667292] bg-[#667292] text-white' : 'border-[#bccad6] text-[#667292] hover:bg-[#eef1f5]'
                                        } disabled:opacity-40`}
                                        dangerouslySetInnerHTML={{ __html: l.label }}
                                    />
                                ))}
                            </div>
                        </>
                    )}
                </div>
            </PageCard>
        </AuthenticatedLayout>
    );
}