// resources/js/Pages/Price/Index.jsx
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import PageHeading from '@/Components/PageHeading';
import PageCard from '@/Components/PageCard';
import Pagination from '@/Components/ui/Pagination';
import useServerFilters from '@/Hooks/useServerFilters';
import { FilterBar, SearchBox, Tabs, EmptyState, Pill } from '@/Components/Index';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/Components/ui/table';
import { Button } from '@/Components/ui/Button';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { ChevronDown, ChevronRight, ArrowDownRight, ArrowUpRight, PackagePlus } from 'lucide-react';
import axios from 'axios';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { cx } from '@/Components/ui/kit';

const peso = (n) =>
    '₱' + Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const day = (v) => (v ? new Date(v).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '—');
const dayTime = (v) => (v ? new Date(v).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');

const SOURCE = { stock_in: 'Stock in', manual: 'Manual update' };

const mobileText = ' !text-base sm:!text-sm min-h-11 sm:min-h-0';
const inputBase =
    'block w-full rounded-md border border-[#bccad6] px-3 py-2 text-[#3a4157] focus:border-[#667292] focus:outline-none focus:ring-2 focus:ring-[#8d9db6]/40';

/** Change indicator between a price and the one before it. */
function Delta({ now, before }) {
    if (before === undefined || before === null) return <span className="text-xs text-slate-400">First price</span>;
    const diff = now - before;
    if (Math.abs(diff) < 0.005) return <span className="text-xs text-slate-500">No change</span>;
    const up = diff > 0;
    const pct = before > 0 ? ` (${Math.abs((diff / before) * 100).toFixed(1)}%)` : '';
    const Icon = up ? ArrowUpRight : ArrowDownRight;
    return (
        <span className={cx('inline-flex items-center gap-0.5 text-xs font-medium tabular-nums', up ? 'text-red-600' : 'text-emerald-700')}>
            <Icon className="size-3.5" />
            {up ? '+' : '−'}{peso(Math.abs(diff))}{pct}
        </span>
    );
}

/** Update form + full price history for one variant. */
function PriceDetail({ row, canEdit }) {
    const serverErrors = usePage().props.errors ?? {};
    const [history, setHistory] = useState(null);
    const [price, setPrice] = useState('');
    const [note, setNote] = useState('');
    const [saving, setSaving] = useState(false);

    const load = useCallback(() => {
        axios.get(route('item-prices.history', row.id)).then((res) => setHistory(res.data));
    }, [row.id]);

    useEffect(load, [load]);

    const save = (e) => {
        e.preventDefault();
        if (price === '') return;
        setSaving(true);
        router.put(
            route('item-prices.update', row.id),
            { price, note },
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => {
                    setPrice('');
                    setNote('');
                    load();
                },
                onFinish: () => setSaving(false),
            },
        );
    };

    return (
        <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
            {canEdit && (
                <form onSubmit={save} noValidate className="grid gap-3 sm:grid-cols-[160px_minmax(0,1fr)_auto] sm:items-start">
                    <div>
                        <label htmlFor={`price_${row.id}`} className="mb-1 block text-xs font-medium text-slate-500">
                            New buying price (₱)
                        </label>
                        <input
                            id={`price_${row.id}`}
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="0.01"
                            placeholder="0.00"
                            value={price}
                            onChange={(e) => setPrice(e.target.value)}
                            className={cx(inputBase, 'text-right', serverErrors.price && 'border-red-400') + mobileText}
                        />
                        {serverErrors.price && <p className="mt-1 text-xs text-red-600">{serverErrors.price}</p>}
                    </div>
                    <div>
                        <label htmlFor={`note_${row.id}`} className="mb-1 block text-xs font-medium text-slate-500">Reason (optional)</label>
                        <input
                            id={`note_${row.id}`}
                            type="text"
                            maxLength={255}
                            placeholder="e.g. Supplier raised prices"
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            className={inputBase + mobileText}
                        />
                        {serverErrors.note && <p className="mt-1 text-xs text-red-600">{serverErrors.note}</p>}
                    </div>
                    <div className="sm:pt-5">
                        <Button type="submit" variant="brand" className="min-h-11 w-full sm:min-h-0 sm:w-auto" disabled={saving || price === ''}>
                            {saving ? 'Saving…' : 'Save price'}
                        </Button>
                    </div>
                </form>
            )}

            <div>
                <p className="mb-2 text-xs font-medium text-slate-500">Price history</p>

                {history === null ? (
                    <p className="text-sm text-slate-500">Loading…</p>
                ) : history.length === 0 ? (
                    <p className="text-sm text-slate-500">
                        No price saved yet. It is set on the next Stock in{canEdit ? ', or save one above' : ''}.
                    </p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[560px] text-left text-sm">
                            <thead>
                                <tr className="border-b border-slate-100 text-xs text-slate-500">
                                    <th className="py-1.5 pr-3 font-medium">Price</th>
                                    <th className="py-1.5 pr-3 font-medium">Change</th>
                                    <th className="py-1.5 pr-3 font-medium">From</th>
                                    <th className="py-1.5 pr-3 font-medium">Until</th>
                                    <th className="py-1.5 font-medium">Source</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {history.map((h, i) => (
                                    <tr key={h.id}>
                                        <td className="py-2 pr-3 font-semibold tabular-nums text-slate-900">{peso(h.price)}</td>
                                        <td className="py-2 pr-3"><Delta now={h.price} before={history[i + 1]?.price} /></td>
                                        <td className="whitespace-nowrap py-2 pr-3 text-xs text-slate-600">{dayTime(h.started_at)}</td>
                                        <td className="whitespace-nowrap py-2 pr-3 text-xs text-slate-600">
                                            {h.ended_at ? dayTime(h.ended_at) : <Pill tone="emerald">Active</Pill>}
                                        </td>
                                        <td className="py-2 text-xs text-slate-600">
                                            {SOURCE[h.source] ?? h.source}
                                            {h.receipt_id ? ` · Receipt #${h.receipt_id}` : ''}
                                            {h.by ? ` · ${h.by}` : ''}
                                            {h.note && !h.receipt_id ? ` · ${h.note}` : ''}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}

export default function Index({ variants: paginator, filters: initialFilters, counts }) {
    const can = usePage().props.auth?.can ?? {};
    // PERMISSION: price.edit -> the "New buying price" form (the server checks it again).
    const canEdit = Boolean(can.edit_prices);

    const [filters, setFilter] = useServerFilters(route('item-prices.index'), initialFilters);
    const [openId, setOpenId] = useState(null);

    const rows = paginator.data;
    const toggle = (id) => setOpenId((cur) => (cur === id ? null : id));
    const noData = (counts?.all ?? 0) === 0;

    return (
        <AuthenticatedLayout
            header={<PageHeading title="Price tracker" subtitle="What each product costs to buy, and every price it had before." />}
        >
            <Head title="Price tracker" />

            <PageCard
                toolbar={
                    <div className="flex flex-col gap-3 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                        <p className="text-sm text-slate-600">
                            Prices are set from Stock in, or by hand below. Old prices stay here for reference.
                        </p>
                        <Link href={route('stock-in.index')} className="block w-full sm:w-auto">
                            <Button variant="outline" className="min-h-11 w-full sm:min-h-0 sm:w-auto">
                                <PackagePlus />
                                Stock in
                            </Button>
                        </Link>
                    </div>
                }
            >
                <div className="p-3 sm:p-5">
                    {!noData && (
                        <FilterBar>
                            <Tabs
                                label="Show"
                                value={filters.show}
                                onChange={(v) => setFilter('show', v)}
                                options={[
                                    ['all', 'All', counts?.all ?? 0],
                                    ['missing', 'No price yet', counts?.missing ?? 0],
                                ]}
                            />
                            <SearchBox
                                value={filters.search}
                                onChange={(v) => setFilter('search', v)}
                                placeholder="Search item, brand or size"
                                label="Search prices"
                            />
                        </FilterBar>
                    )}

                    {rows.length === 0 ? (
                        <EmptyState
                            title={noData ? 'No items yet' : filters.show === 'missing' ? 'Every item has a price' : 'No items found'}
                            hint={noData ? 'Create an item first.' : 'Try a different filter or search.'}
                        />
                    ) : (
                        <div className="overflow-x-auto">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-10" />
                                        <TableHead>Item</TableHead>
                                        <TableHead>Size</TableHead>
                                        <TableHead className="text-right">Buying price</TableHead>
                                        <TableHead>Active since</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {rows.map((r) => {
                                        const open = openId === r.id;
                                        return (
                                            <Fragment key={r.id}>
                                                <TableRow className={cx('cursor-pointer', open && 'bg-slate-50')} onClick={() => toggle(r.id)}>
                                                    <TableCell className="w-10 pr-0">
                                                        <button
                                                            type="button"
                                                            aria-expanded={open}
                                                            aria-label={open ? `Hide prices of ${r.item_name}` : `Show prices of ${r.item_name}`}
                                                            className="flex size-9 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#667292]/40"
                                                        >
                                                            {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                                                        </button>
                                                    </TableCell>
                                                    <TableCell>
                                                        <span className="block font-medium text-slate-900">{r.item_name}</span>
                                                        <span className="block text-xs text-slate-500">{r.brand_name}</span>
                                                    </TableCell>
                                                    <TableCell><Pill>{r.spec}</Pill></TableCell>
                                                    <TableCell className="text-right">
                                                        {r.buying_price === null ? (
                                                            <Pill tone="amber">No price yet</Pill>
                                                        ) : (
                                                            <span className="font-semibold tabular-nums text-slate-900">{peso(r.buying_price)}</span>
                                                        )}
                                                    </TableCell>
                                                    <TableCell className="whitespace-nowrap text-xs text-slate-600">{day(r.price_since)}</TableCell>
                                                </TableRow>

                                                {open && (
                                                    <TableRow className="bg-slate-50 hover:bg-slate-50">
                                                        <TableCell colSpan={5} className="px-4 pb-4 pt-0">
                                                            <PriceDetail row={r} canEdit={canEdit} />
                                                        </TableCell>
                                                    </TableRow>
                                                )}
                                            </Fragment>
                                        );
                                    })}
                                </TableBody>
                            </Table>
                        </div>
                    )}

                    <Pagination paginator={paginator} onPerPageChange={(n) => setFilter('per_page', n)} />
                </div>
            </PageCard>
        </AuthenticatedLayout>
    );
}