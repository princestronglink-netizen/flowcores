// resources/js/Pages/Equipment/Index.jsx
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import PageHeading from '@/Components/PageHeading';
import PageCard from '@/Components/PageCard';
import PageToolbar from '@/Components/PageToolbar';
import ConfirmDelete from '@/Components/ConfirmationModal/ConfirmDelete';
import ConfirmModal from '@/Components/ConfirmationModal/ConfirmModal';
import { Button } from '@/Components/ui/Button';
import EquipmentFormModal from '@/Components/Equipment/EquipmentFormModal';
import PullOutModal from '@/Components/Equipment/PullOutModal';
import EditPullOutModal from '@/Components/Equipment/EditPullOutModal';
import MoveModal from '@/Components/Equipment/MoveModal';
import EquipmentDetailModal from '@/Components/Equipment/EquipmentDetailModal';
import EquipmentBoard from '@/Components/Equipment/EquipmentBoard';
import EquipmentToolbar from '@/Components/Equipment/EquipmentToolbar';
import StockToast from '@/Components/Pipeline/StockToast';
import { Head, router } from '@inertiajs/react';
import { AlertTriangle, Plus } from 'lucide-react';
import { useState } from 'react';

/**
 * A board like the pipeline. Drag a card to another column, or use the button on the card.
 * Nothing changes by itself: a drop only opens a modal, and the user confirms the condition / location.
 * The server checks every permission again (see EquipmentController).
 *   can.create  New equipment          can.edit    Edit details      can.delete  Delete
 *   can.columns Board columns / zones this user may move cards into (equipment.stage.{column}.move)
 */
export default function Index({ equipment = [], clients = [], total = 0, disposed = 0, limit = 1000, can = {} }) {
    const [query, setQuery] = useState('');
    const [condition, setCondition] = useState('');

    const [form, setForm] = useState({ show: false, equipment: null });
    const [pullOut, setPullOut] = useState(null); // { equipment, mode: 'request' | 'complete' }
    const [moving, setMoving] = useState(null); // { equipment, mode: 'issue' | 'transfer', condition? }
    const [viewingId, setViewingId] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [cancelling, setCancelling] = useState(null);
    const [isCancelling, setIsCancelling] = useState(false);
    const [editingPullOut, setEditingPullOut] = useState(null);
    const anyColumn = (can.columns?.length ?? 0) > 0;
    const [disposing, setDisposing] = useState(null);
    const [isDisposing, setIsDisposing] = useState(false);
    const [notice, setNotice] = useState(null);

    const matches = (e) => {
        if (condition && e.condition !== condition) return false;
        const term = query.trim().toLowerCase();
        if (!term) return true;
        return [e.name, e.property_tag, e.brand, e.model, e.serial_number, e.location_detail, e.client?.client_name]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(term);
    };

    const shown = equipment.filter(matches);
    const overdue = equipment.filter((e) => e.is_pull_out_overdue).length;
    const viewing = equipment.find((e) => e.id === viewingId) ?? null; // stays up to date after a save

    // One entry point for the card buttons AND the board drops.
    const handleAction = (kind, e, plan = {}) => {
        if (kind === 'issue') setMoving({ equipment: e, mode: 'issue' });
        else if (kind === 'transfer') setMoving({ equipment: e, mode: 'transfer', condition: plan.condition });
        else if (kind === 'request') setPullOut({ equipment: e, mode: 'request' });
        // The pull-out modal keeps the unit's own condition. Nothing is preset.
        else if (kind === 'complete') setPullOut({ equipment: e, mode: 'complete' });
        else if (kind === 'cancel') setCancelling(e);
        else if (kind === 'dispose') setDisposing(e);
        else if (kind === 'editPullOut') setEditingPullOut(e);
    };

    const confirmDispose = () => {
        if (!disposing || isDisposing) return;
        router.post(route('equipment.dispose', disposing.id), {}, {
            preserveScroll: true,
            onStart: () => setIsDisposing(true),
            onError: (errors) => setNotice(Object.values(errors)[0]),
            onFinish: () => {
                setIsDisposing(false);
                setDisposing(null);
            },
        });
    };

    const confirmCancel = () => {
        if (!cancelling || isCancelling) return;
        router.post(route('equipment.pullout.cancel', cancelling.id), {}, {
            preserveScroll: true,
            onStart: () => setIsCancelling(true),
            onError: (errors) => setNotice(Object.values(errors)[0]),
            onFinish: () => {
                setIsCancelling(false);
                setCancelling(null);
            },
        });
    };

    // Close the detail first, then open the next modal.
    const fromDetail = (fn) => (e) => {
        setViewingId(null);
        fn(e);
    };

    return (
        <AuthenticatedLayout header={<PageHeading title="Equipment" subtitle="Where each unit is, its condition, and what needs pulling out." />}>
            <Head title="Equipment" />

            <PageCard
                toolbar={
                    can.create ? (
                        <PageToolbar>
                            <Button variant="brand" onClick={() => setForm({ show: true, equipment: null })}>
                                <Plus />
                                <span className="sm:hidden">New</span>
                                <span className="hidden sm:inline">New equipment</span>
                            </Button>
                        </PageToolbar>
                    ) : undefined
                }
            >
                {total === 0 ? (
                    <div className="py-12 text-center">
                        <p className="text-sm font-medium text-slate-700">No equipment yet</p>
                        <p className="mt-1 text-sm text-slate-500">{can.create ? 'Add your first unit.' : 'Ask an administrator to add equipment.'}</p>
                    </div>
                ) : (
                    <div className="flex h-[calc(100dvh-8.5rem)] min-h-[440px] w-full min-w-0 flex-col gap-2 px-2 sm:h-[calc(100dvh-9rem)] sm:min-h-[520px] sm:gap-4 sm:px-0">
                        <EquipmentToolbar
                            query={query}
                            onQuery={setQuery}
                            condition={condition}
                            onCondition={setCondition}
                            shown={shown.length}
                            total={equipment.length}
                        />

                        {overdue > 0 && (
                            <p className="flex shrink-0 items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
                                <AlertTriangle className="size-4 shrink-0" />
                                {overdue} {overdue === 1 ? 'unit is' : 'units are'} past the pull-out date.
                            </p>
                        )}

                        <EquipmentBoard rows={shown} can={can} disposedCount={disposed} onAction={handleAction} onNotice={setNotice} onOpen={(e) => setViewingId(e.id)} />

                        {total > limit && (
                            <p className="shrink-0 text-xs text-slate-500">Showing the newest {limit} of {total} units. Use search to find others.</p>
                        )}
                    </div>
                )}
            </PageCard>

            <EquipmentDetailModal
                equipment={viewing}
                can={can}
                onClose={() => setViewingId(null)}
                onEdit={fromDetail((e) => setForm({ show: true, equipment: e }))}
                onDelete={fromDetail(setDeleting)}
                onMove={fromDetail((e) => setMoving({ equipment: e, mode: 'transfer' }))}
                onCancelPullOut={fromDetail(setCancelling)}
                onEditPullOut={fromDetail(setEditingPullOut)}
            />

            {(can.create || can.edit) && (
                <EquipmentFormModal
                    show={form.show}
                    equipment={form.equipment}
                    clients={clients}
                    onClose={() => setForm({ show: false, equipment: null })}
                />
            )}

            {anyColumn && <PullOutModal target={pullOut} onClose={() => setPullOut(null)} />}

            {anyColumn && <EditPullOutModal equipment={editingPullOut} onClose={() => setEditingPullOut(null)} />}

            {anyColumn && <MoveModal target={moving} clients={clients} onClose={() => setMoving(null)} />}

            {can.delete && (
                <ConfirmDelete
                    show={Boolean(deleting)}
                    onClose={() => setDeleting(null)}
                    deleteUrl={deleting ? route('equipment.destroy', deleting.id) : null}
                    itemLabel={deleting ? `"${deleting.name}" and its history` : 'this equipment'}
                    title="Delete equipment?"
                />
            )}

            <ConfirmModal
                show={Boolean(cancelling)}
                onClose={() => !isCancelling && setCancelling(null)}
                onConfirm={confirmCancel}
                title={`Cancel pull-out of ${cancelling?.name ?? ''}?`}
                description="The unit stays at the client and is no longer flagged."
                confirmLabel={isCancelling ? 'Cancelling…' : 'Cancel pull-out'}
                cancelLabel="Keep it"
                variant="brand"
                processing={isCancelling}
            />

            <ConfirmModal
                show={Boolean(disposing)}
                onClose={() => !isDisposing && setDisposing(null)}
                onConfirm={confirmDispose}
                title={`Dispose of ${disposing?.name ?? ''}?`}
                description="It will leave the board and be archived. Its history is kept."
                confirmLabel={isDisposing ? 'Disposing…' : 'Mark disposed'}
                cancelLabel="Cancel"
                variant="danger"
                processing={isDisposing}
            />

            <StockToast message={notice} title="Can't do that" tone="warning" onClose={() => setNotice(null)} />
        </AuthenticatedLayout>
    );
}