// resources/js/Pages/Equipment/List.jsx
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import PageHeading from '@/Components/PageHeading';
import PageCard from '@/Components/PageCard';
import PageToolbar from '@/Components/PageToolbar';
import ConfirmDelete from '@/Components/ConfirmationModal/ConfirmDelete';
import Pagination from '@/Components/ui/Pagination';
import useServerFilters from '@/Hooks/useServerFilters';
import { FilterBar, FilterSelect, SearchBox } from '@/Components/Index';
import { Button } from '@/Components/ui/Button';
import EquipmentFormModal from '@/Components/Equipment/EquipmentFormModal';
import EquipmentListTable from '@/Components/Equipment/EquipmentListTable';
import { Head } from '@inertiajs/react';
import { Plus } from 'lucide-react';
import { useState } from 'react';

const STATUS_OPTIONS = [
    ['all', 'All active'],
    ['stock', 'In stock'],
    ['client', 'At client'],
    ['needs', 'Needs pull-out'],
    ['pulled', 'Pulled out'],
    ['service', 'Service units'],
    ['disposal', 'For disposal'],
    ['disposed', 'Disposed (archived)'],
];

/**
 * Every unit with its details, like the Items page. Search, status and page size run on the server.
 *   can.create  New equipment     can.edit  Edit details     can.delete  Delete
 *   can.ledger  "View history" (opens the Equipment ledger for that unit)
 * The server checks every permission again (EquipmentController / EquipmentListController).
 */
export default function List({ equipment: paginator, clients = [], counts = {}, filters: initialFilters, can = {} }) {
    const [filters, setFilter] = useServerFilters(route('equipment-list.index'), initialFilters);

    const [openIds, setOpenIds] = useState(() => new Set());
    const [form, setForm] = useState({ show: false, equipment: null });
    const [deleting, setDeleting] = useState(null);

    const rows = paginator.data;

    // "Expand all" applies to the rows on this page.
    const allOpen = rows.length > 0 && rows.every((r) => openIds.has(r.id));
    const toggle = (id) =>
        setOpenIds((prev) => {
            const next = new Set(prev);
            next.has(id) ? next.delete(id) : next.add(id);
            return next;
        });
    const toggleAll = () => setOpenIds(allOpen ? new Set() : new Set(rows.map((r) => r.id)));

    const hasFilters = Boolean(filters.search || (filters.status && filters.status !== 'all'));
    const clearFilters = () => {
        setFilter('search', '');
        setFilter('status', 'all');
    };

    const noData = (counts.all ?? 0) + (counts.disposed ?? 0) === 0;
    const emptyTitle = noData ? 'No equipment yet' : 'No equipment found';
    const emptyHint = noData ? (can.create ? 'Add your first unit.' : undefined) : 'Try a different filter or search.';

    return (
        <AuthenticatedLayout header={<PageHeading title="Equipment list" subtitle="Every unit with its details, location and condition." />}>
            <Head title="Equipment list" />

            <PageCard
                toolbar={
                    can.create ? (
                        <PageToolbar>
                            <Button variant="brand" className="min-h-11 w-full sm:min-h-0 sm:w-auto" onClick={() => setForm({ show: true, equipment: null })}>
                                <Plus />
                                New equipment
                            </Button>
                        </PageToolbar>
                    ) : undefined
                }
            >
                <div className="p-3 sm:p-5">
                    {!noData && (
                        <FilterBar>
                            <SearchBox
                                value={filters.search}
                                onChange={(v) => setFilter('search', v)}
                                placeholder="Search name, tag, serial, brand or client"
                                label="Search equipment"
                            />
                            <FilterSelect label="Filter by status" value={filters.status} onChange={(v) => setFilter('status', v)}>
                                {STATUS_OPTIONS.map(([value, text]) => (
                                    <option key={value} value={value}>
                                        {text} ({counts[value] ?? 0})
                                    </option>
                                ))}
                            </FilterSelect>

                            <div className="flex w-full items-center justify-between gap-2 sm:ml-auto sm:w-auto sm:justify-end">
                                {hasFilters && (
                                    <Button variant="ghost" onClick={clearFilters} className="min-h-11 sm:min-h-0">
                                        Clear filters
                                    </Button>
                                )}
                                {rows.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={toggleAll}
                                        className="ml-auto inline-flex min-h-11 items-center px-2 text-sm font-medium text-slate-700 hover:underline sm:min-h-0 sm:text-xs"
                                    >
                                        {allOpen ? 'Collapse all' : 'Expand all'}
                                    </button>
                                )}
                            </div>
                        </FilterBar>
                    )}

                    <EquipmentListTable
                        rows={rows}
                        canEdit={Boolean(can.edit)}
                        canDelete={Boolean(can.delete)}
                        canLedger={Boolean(can.ledger)}
                        openIds={openIds}
                        onToggle={toggle}
                        onEdit={(e) => setForm({ show: true, equipment: e })}
                        onDelete={setDeleting}
                        emptyTitle={emptyTitle}
                        emptyHint={emptyHint}
                    />

                    <Pagination paginator={paginator} onPerPageChange={(n) => setFilter('per_page', n)} />
                </div>
            </PageCard>

            {(can.create || can.edit) && (
                <EquipmentFormModal
                    show={form.show}
                    equipment={form.equipment}
                    clients={clients}
                    onClose={() => setForm({ show: false, equipment: null })}
                />
            )}

            {can.delete && (
                <ConfirmDelete
                    show={Boolean(deleting)}
                    onClose={() => setDeleting(null)}
                    deleteUrl={deleting ? route('equipment.destroy', deleting.id) : null}
                    itemLabel={deleting ? `"${deleting.name}" and its history` : 'this equipment'}
                    title="Delete equipment?"
                />
            )}
        </AuthenticatedLayout>
    );
}