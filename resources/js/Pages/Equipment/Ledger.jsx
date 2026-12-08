// resources/js/Pages/Equipment/Ledger.jsx
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import PageHeading from '@/Components/PageHeading';
import PageCard from '@/Components/PageCard';
import Pagination from '@/Components/ui/Pagination';
import useServerFilters from '@/Hooks/useServerFilters';
import { EmptyState, FilterBar, FilterSelect, SearchBox } from '@/Components/Index';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/Components/ui/table';
import { Button } from '@/Components/ui/Button';
import { Head } from '@inertiajs/react';
import { X } from 'lucide-react';
import { EVENT_LABELS, conditionLabel } from '@/Components/Equipment/equipmentMeta';
import { dateText } from '@/Components/Equipment/EquipmentParts';

const EVENT_STYLES = {
    created: 'bg-sky-100 text-sky-700',
    issued: 'bg-violet-100 text-violet-700',
    transferred: 'bg-slate-100 text-slate-700',
    location: 'bg-slate-100 text-slate-700',
    condition: 'bg-fuchsia-100 text-fuchsia-700',
    pull_out_requested: 'bg-amber-100 text-amber-700',
    pull_out_updated: 'bg-amber-100 text-amber-700',
    pull_out_cancelled: 'bg-slate-100 text-slate-700',
    pulled_out: 'bg-teal-100 text-teal-700',
    disposed: 'bg-red-100 text-red-700',
};

const when = (v) => new Date(v).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

// Condition rows store the raw value, so show the nice label.
const valueText = (l, v) => {
    if (v === null || v === undefined || v === '') return null;
    if (l.event === 'pull_out_updated') return dateText(v);
    return l.event === 'condition' || l.event === 'created' ? conditionLabel(v) : v;
};

/** "Warehouse → Client A", "Pull out by Dec 7, 2026", "New"... */
const changeText = (l) => {
    if (l.event === 'pull_out_requested') return l.to ? `Pull out by ${dateText(l.to)}` : 'No due date';

    const from = valueText(l, l.from);
    const to = valueText(l, l.to);
    if (!from && !to) return null;

    return `${from ? `${from} → ` : ''}${to ?? '—'}`;
};

const unitName = (l) => l.unit?.name ?? 'Deleted unit';
const unitSub = (l) => [l.unit?.property_tag && `Tag ${l.unit.property_tag}`, [l.unit?.brand, l.unit?.model].filter(Boolean).join(' ')].filter(Boolean).join(' · ');

function EventPill({ event }) {
    return (
        <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${EVENT_STYLES[event] ?? 'bg-slate-100 text-slate-700'}`}>
            {EVENT_LABELS[event] ?? event}
        </span>
    );
}

/** Every movement of every unit, newest first. Read only. Search, event and page size run on the server. */
export default function Ledger({ logs: paginator, unit = null, filters: initialFilters }) {
    const [filters, setFilter] = useServerFilters(route('equipment-ledger.index'), initialFilters);

    const rows = paginator.data;
    const hasFilters = Boolean(filters.search || filters.event || filters.unit);
    const clearFilters = () => {
        setFilter('search', '');
        setFilter('event', '');
        setFilter('unit', '');
    };

    return (
        <AuthenticatedLayout header={<PageHeading title="Equipment ledger" subtitle="Every movement of every unit, who made it and when." />}>
            <Head title="Equipment ledger" />

            <PageCard>
                <div className="p-3 sm:p-5">
                    {filters.unit && (
                        <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-[#bccad6] bg-[#eef1f5]/60 px-3 py-2 text-sm text-[#3a4157]">
                            <span className="min-w-0 truncate">
                                Showing the history of <b>{unit?.name ?? 'this unit'}</b>
                                {unit?.property_tag && ` · ${unit.property_tag}`}
                            </span>
                            <button
                                type="button"
                                onClick={() => setFilter('unit', '')}
                                className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-md px-2 text-sm font-medium text-[#667292] hover:bg-white"
                            >
                                <X className="size-4" /> All units
                            </button>
                        </div>
                    )}

                    <FilterBar>
                        <SearchBox
                            value={filters.search}
                            onChange={(v) => setFilter('search', v)}
                            placeholder="Search name, tag, serial or note"
                            label="Search the equipment ledger"
                        />
                        <FilterSelect label="Filter by movement" value={filters.event} onChange={(v) => setFilter('event', v)}>
                            <option value="">All movements</option>
                            {Object.entries(EVENT_LABELS).map(([value, label]) => (
                                <option key={value} value={value}>{label}</option>
                            ))}
                        </FilterSelect>

                        {hasFilters && (
                            <div className="flex w-full items-center sm:ml-auto sm:w-auto sm:justify-end">
                                <Button variant="ghost" onClick={clearFilters} className="min-h-11 sm:min-h-0">
                                    Clear filters
                                </Button>
                            </div>
                        )}
                    </FilterBar>

                    {rows.length === 0 ? (
                        <EmptyState
                            title="No movements found"
                            hint={hasFilters ? 'Try a different filter or search.' : 'Movements show up here as soon as a unit is added, issued, moved or pulled out.'}
                        />
                    ) : (
                        <>
                            {/* ---------- Phones & small tablets: one card per movement ---------- */}
                            <ul className="space-y-3 md:hidden">
                                {rows.map((l) => {
                                    const change = changeText(l);
                                    return (
                                        <li key={l.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="min-w-0">
                                                    <p className="break-words text-sm font-semibold text-slate-900">{unitName(l)}</p>
                                                    {unitSub(l) && <p className="break-words text-xs text-slate-500">{unitSub(l)}</p>}
                                                </div>
                                                <EventPill event={l.event} />
                                            </div>

                                            {change && <p className="mt-2 break-words text-sm text-slate-700">{change}</p>}
                                            {l.note && <p className="mt-1 break-words text-xs text-slate-600">{l.note}</p>}

                                            <p className="mt-2 text-xs text-slate-500">
                                                {when(l.created_at)}
                                                {l.by && ` · by ${l.by}`}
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
                                            <TableHead>Equipment</TableHead>
                                            <TableHead>Movement</TableHead>
                                            <TableHead>Change</TableHead>
                                            <TableHead>Note</TableHead>
                                            <TableHead>By</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {rows.map((l) => (
                                            <TableRow key={l.id}>
                                                <TableCell className="whitespace-nowrap text-xs">{when(l.created_at)}</TableCell>
                                                <TableCell>
                                                    <span className="block font-medium">{unitName(l)}</span>
                                                    {unitSub(l) && <span className="block text-xs text-muted-foreground">{unitSub(l)}</span>}
                                                </TableCell>
                                                <TableCell><EventPill event={l.event} /></TableCell>
                                                <TableCell className="text-sm">{changeText(l) ?? '—'}</TableCell>
                                                <TableCell className="text-xs text-muted-foreground">{l.note || '—'}</TableCell>
                                                <TableCell className="text-xs">{l.by ?? '—'}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                        </>
                    )}

                    <Pagination paginator={paginator} onPerPageChange={(n) => setFilter('per_page', n)} />
                </div>
            </PageCard>
        </AuthenticatedLayout>
    );
}