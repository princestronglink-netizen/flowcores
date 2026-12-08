import { useEffect, useState } from 'react';
import Modal from '@/Components/Modal';
import { Button } from '@/Components/ui/Button';
import { AlertTriangle, ArrowRightLeft, CalendarDays, Pencil, Trash2, Undo2, Wrench } from 'lucide-react';
import { COLUMNS, EVENT_LABELS, columnOf, conditionLabel, conditionMeta, locationText, mayMoveTo } from './equipmentMeta';
import { dateText, specText } from './EquipmentParts';

const when = (v) => new Date(v).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

// Condition rows store the raw value, so show the nice label.
const valueText = (log, v) => {
    if (log.event === 'pull_out_updated') return v ? dateText(v) : 'No date';
    return log.event === 'condition' || log.event === 'created' ? conditionLabel(v) : v;
};

function Meta({ label, children }) {
    const empty = children === null || children === undefined || children === '';
    return (
        <div className="min-w-0">
            <dt className="text-xs font-semibold uppercase tracking-wider text-[#6b84a8]">{label}</dt>
            <dd className="mt-1 break-words text-base text-slate-900">{empty ? '—' : children}</dd>
        </div>
    );
}

/**
 * One modal for everything about a unit: details, where it is, history, and the less common actions.
 * (Issue / Pull out / Mark pulled out are buttons on the card itself.)
 */
export default function EquipmentDetailModal({ equipment, can, onClose, onEdit, onDelete, onMove, onCancelPullOut, onEditPullOut }) {
    const [rows, setRows] = useState(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        if (!equipment) return;
        setRows(null);
        setFailed(false);

        fetch(route('equipment.history', equipment.id), { headers: { Accept: 'application/json' } })
            .then((r) => (r.ok ? r.json() : Promise.reject()))
            .then(setRows)
            .catch(() => setFailed(true));
    }, [equipment?.id]);

    const col = equipment ? COLUMNS.find((c) => c.id === columnOf(equipment)) : null;
    const cond = equipment ? conditionMeta(equipment.condition) : null;
    const atClient = equipment?.location_type === 'client_site';
    const needsPullOut = equipment?.pull_out_status === 'for_pull_out';

    return (
        <Modal show={Boolean(equipment)} onClose={onClose} maxWidth="2xl">
            {equipment && (
                <div className="flex max-h-[94dvh] flex-col bg-[#fbfcfe]">
                    <div className="flex-1 space-y-5 overflow-y-auto px-4 pb-6 pt-5 sm:px-8 sm:pt-7">
                        {/* Header */}
                        <div className="flex items-center gap-3 sm:gap-4">
                            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#eef3fa] text-[#1b4a7d] sm:size-14">
                                <Wrench className="size-6 sm:size-7" strokeWidth={1.5} />
                            </span>
                            <div className="min-w-0">
                                <h2 className="truncate text-xl font-extrabold text-[#12306b] sm:text-2xl">{equipment.name}</h2>
                                <p className="truncate text-sm text-[#6b84a8]">{specText(equipment)}</p>
                            </div>
                        </div>

                        {/* Overdue warning */}
                        {equipment.is_pull_out_overdue && (
                            <p className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
                                <AlertTriangle className="size-4 shrink-0" />
                                Pull-out was due {dateText(equipment.pull_out_due_date)}.
                            </p>
                        )}

                        {/* Info */}
                        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3">
                            <Meta label="Status">
                                {col && <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${col.badge}`}>{col.label}</span>}
                            </Meta>
                            <Meta label="Condition">
                                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${cond.tone}`}>{cond.label}</span>
                            </Meta>
                            <Meta label="Location">{locationText(equipment)}</Meta>
                            {needsPullOut && <Meta label="Pull out by">{equipment.pull_out_due_date ? dateText(equipment.pull_out_due_date) : 'No due date'}</Meta>}
                            {needsPullOut && <Meta label="Reason">{equipment.pull_out_reason}</Meta>}
                            {equipment.pull_out_status === 'pulled_out' && <Meta label="Pulled out">{dateText(equipment.pulled_out_at)}</Meta>}
                        </dl>

                        {equipment.remarks && (
                            <div className="rounded-xl border border-[#dbe4ef] px-4 py-3">
                                <p className="text-xs font-semibold uppercase tracking-wider text-[#6b84a8]">Remarks</p>
                                <p className="mt-1 whitespace-pre-line text-sm text-slate-800">{equipment.remarks}</p>
                            </div>
                        )}

                        {/* History */}
                        <div className="space-y-2">
                            <h3 className="text-sm font-bold uppercase tracking-[0.15em] text-[#12306b]">History</h3>
                            {failed && <p className="text-sm text-red-600">Could not load the history.</p>}
                            {!failed && rows === null && <p className="text-sm text-[#667292]">Loading…</p>}
                            {rows?.length === 0 && <p className="text-sm text-[#667292]">No history yet.</p>}

                            <ol className="space-y-2">
                                {(rows ?? []).map((l) => (
                                    <li key={l.id} className="rounded-lg border border-[#e3eaf3] bg-white px-3 py-2.5">
                                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                                            <p className="text-sm font-semibold text-[#3a4157]">{EVENT_LABELS[l.event] ?? l.event}</p>
                                            <p className="text-xs text-slate-500">
                                                {when(l.created_at)}
                                                {l.by && ` · ${l.by}`}
                                            </p>
                                        </div>
                                        {(l.from || l.to) && l.event !== 'pull_out_requested' && (
                                            <p className="mt-0.5 text-sm text-slate-600">
                                                {l.from ? `${valueText(l, l.from)} → ` : ''}
                                                <b>{valueText(l, l.to)}</b>
                                            </p>
                                        )}
                                        {l.event === 'pull_out_requested' && l.to && (
                                            <p className="mt-0.5 text-sm text-slate-600">Pull out by <b>{dateText(l.to)}</b></p>
                                        )}
                                        {l.note && <p className="mt-0.5 text-xs text-slate-500">{l.note}</p>}
                                    </li>
                                ))}
                            </ol>
                        </div>
                    </div>

                    {/* Footer actions */}
                    <div className="flex flex-wrap items-center justify-end gap-2 border-t bg-muted/30 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-8">
                        {can.delete && (
                            <Button type="button" variant="outline" className="h-11 text-red-600 sm:mr-auto sm:h-auto" onClick={() => onDelete(equipment)}>
                                <Trash2 className="size-3.5" /> Delete
                            </Button>
                        )}
                        {mayMoveTo(can, 'needs') && needsPullOut && (
                            <Button type="button" variant="outline" className="h-11 sm:h-auto" onClick={() => onEditPullOut(equipment)}>
                                <CalendarDays className="size-3.5" /> Edit pull-out
                            </Button>
                        )}
                        {mayMoveTo(can, 'client') && needsPullOut && (
                            <Button type="button" variant="outline" className="h-11 sm:h-auto" onClick={() => onCancelPullOut(equipment)}>
                                <Undo2 className="size-3.5" /> Cancel pull-out
                            </Button>
                        )}
                        {['stock', 'service', 'disposal'].some((c) => mayMoveTo(can, c)) && !atClient && (
                            <Button type="button" variant="outline" className="h-11 sm:h-auto" onClick={() => onMove(equipment)}>
                                <ArrowRightLeft className="size-3.5" /> Move
                            </Button>
                        )}
                        {can.edit && (
                            <Button type="button" variant="outline" className="h-11 sm:h-auto" onClick={() => onEdit(equipment)}>
                                <Pencil className="size-3.5" /> Edit
                            </Button>
                        )}
                        <Button type="button" variant="brand" className="h-11 flex-1 sm:h-auto sm:flex-none" onClick={onClose}>
                            Close
                        </Button>
                    </div>
                </div>
            )}
        </Modal>
    );
}