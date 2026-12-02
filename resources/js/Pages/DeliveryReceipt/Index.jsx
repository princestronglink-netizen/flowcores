import { useState } from 'react';
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import PageHeading from '@/Components/PageHeading';
import PageCard from '@/Components/PageCard';
import DeliveryReceiptTable from '@/Components/DeliveryReceipt/DeliveryReceiptTable';
import ConfirmDrModal from '@/Components/DeliveryReceipt/ConfirmDrModal';
import StockToast from '@/Components/Pipeline/StockToast';
import Pagination from '@/Components/ui/Pagination';
import useServerFilters from '@/Hooks/useServerFilters';
import { FilterBar, SearchBox } from '@/Components/Index';
import { Head, usePage } from '@inertiajs/react';

const STATUSES = [
    { value: '', label: 'All' },
    { value: 'pending', label: 'Waiting for signed copy' },
    { value: 'delivered', label: 'Delivered' },
    { value: 'cancelled', label: 'Cancelled' },
];

/**
 * Delivery receipts are created from the pipeline's delivery stage ("Create DR").
 * Here: print them, upload the signed copy (this deducts stock), or cancel an unsigned one.
 *
 * PERMISSION (the server checks again): delivery.view -> page + Print, delivery.record -> Confirm / Cancel
 */
export default function Index({ deliveries: paginator, filters: initialFilters, hasAny, can = {} }) {
    const { flash } = usePage().props;
    const [filters, setFilter] = useServerFilters(route('delivery-receipts.index'), initialFilters);
    const [confirming, setConfirming] = useState(null);
    const [toast, setToast] = useState(null);

    // Show the server message once.
    const message = flash?.stock && flash.stock !== toast?.seen ? flash.stock : null;

    return (
        <AuthenticatedLayout
            header={
                <PageHeading
                    title="Delivery receipts"
                    subtitle="Print the DR, then upload the signed copy to deduct stock and mark the units delivered."
                />
            }
        >
            <Head title="Delivery receipts" />

            <PageCard>
                <div className="p-3 sm:p-5">
                    {hasAny && (
                        <FilterBar>
                            <SearchBox
                                value={filters.search}
                                onChange={(v) => setFilter('search', v)}
                                placeholder="Search DR no., transaction or client"
                            />
                            <select
                                value={filters.status ?? ''}
                                onChange={(e) => setFilter('status', e.target.value)}
                                aria-label="Filter by status"
                                className="h-11 w-full rounded-lg border border-[#bccad6] bg-white px-3 text-base text-[#3a4157] sm:h-10 sm:w-auto sm:text-sm"
                            >
                                {STATUSES.map((s) => (
                                    <option key={s.value} value={s.value}>{s.label}</option>
                                ))}
                            </select>
                        </FilterBar>
                    )}

                    <DeliveryReceiptTable
                        rows={paginator.data}
                        canPrint
                        canConfirm={Boolean(can.confirm)}
                        onConfirm={setConfirming}
                        emptyTitle={hasAny ? 'No delivery receipts found' : 'No delivery receipts yet'}
                        emptyHint={hasAny ? 'Try a different search or status.' : 'Create one with "Deliver" on a card in the delivery stage.'}
                    />

                    <Pagination paginator={paginator} onPerPageChange={(n) => setFilter('per_page', n)} />
                </div>
            </PageCard>

            <ConfirmDrModal delivery={confirming} onClose={() => setConfirming(null)} />

            <StockToast
                message={message}
                title="Done"
                onClose={() => setToast({ seen: flash?.stock })}
            />
        </AuthenticatedLayout>
    );
}