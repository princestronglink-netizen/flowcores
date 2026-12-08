import { AlertTriangle, ArrowRightLeft, History, PackageCheck, PackageMinus, Pencil, Trash2, Truck, Undo2 } from 'lucide-react';

export const dateText = (v) =>
    v ? new Date(v + (String(v).length === 10 ? 'T00:00:00' : '')).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '';

// "Tag PT-0001 · Brand Model · S/N 123", or a dash when none of them is filled in.
export const specText = (e) =>
    [e.property_tag && `Tag ${e.property_tag}`, [e.brand, e.model].filter(Boolean).join(' '), e.serial_number && `S/N ${e.serial_number}`]
        .filter(Boolean)
        .join(' · ') || '—';

/** Needs pull-out / Pulled out badge, with due date or pulled-out date under it. */
export function PullOutBadge({ e }) {
    if (e.pull_out_status === 'for_pull_out') {
        return (
            <div className="space-y-0.5">
                <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
                        e.is_pull_out_overdue ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'
                    }`}
                >
                    {e.is_pull_out_overdue && <AlertTriangle className="size-3" />}
                    Needs pull-out{e.is_pull_out_overdue && ' · overdue'}
                </span>
                <p className="text-xs text-slate-500">
                    {e.pull_out_due_date ? `By ${dateText(e.pull_out_due_date)}` : 'No due date'}
                    {e.pull_out_reason && ` · ${e.pull_out_reason}`}
                </p>
            </div>
        );
    }
    if (e.pull_out_status === 'pulled_out') {
        return (
            <div className="space-y-0.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                    <PackageCheck className="size-3" /> Pulled out
                </span>
                {e.pulled_out_at && <p className="text-xs text-slate-500">{dateText(e.pulled_out_at)}</p>}
            </div>
        );
    }
    return <span className="text-slate-400">—</span>;
}

const iconBtn =
    'inline-flex size-9 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 sm:size-7';
const textBtn = 'inline-flex h-9 items-center gap-1 rounded px-2.5 text-xs font-medium transition sm:h-7 sm:px-2';

/**
 * Row buttons for the list view.
 * onAction(kind, equipment): kind = issue | transfer | request | complete | cancel
 */
export function EquipmentActions({ e, can, onAction, onHistory, onEdit, onDelete }) {
    const atClient = e.location_type === 'client_site';

    return (
        <div className="flex flex-wrap items-center gap-1.5">
            {can.move && !atClient && e.condition !== 'for_disposal' && (
                <button type="button" onClick={() => onAction('issue', e)} className={`${textBtn} bg-[#667292] text-white hover:bg-[#3a4157]`}>
                    <Truck className="size-3.5" /> Issue to site
                </button>
            )}
            {can.move && !atClient && (
                <button
                    type="button"
                    onClick={() => onAction('transfer', e)}
                    className={`${textBtn} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}
                >
                    <ArrowRightLeft className="size-3.5" /> Move
                </button>
            )}
            {can.pullOut && atClient && e.pull_out_status !== 'for_pull_out' && (
                <button
                    type="button"
                    onClick={() => onAction('request', e)}
                    className={`${textBtn} border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100`}
                >
                    <PackageMinus className="size-3.5" /> Pull out
                </button>
            )}
            {can.pullOut && e.pull_out_status === 'for_pull_out' && (
                <>
                    <button type="button" onClick={() => onAction('complete', e)} className={`${textBtn} bg-[#667292] text-white hover:bg-[#3a4157]`}>
                        <PackageCheck className="size-3.5" /> Mark pulled out
                    </button>
                    <button
                        type="button"
                        onClick={() => onAction('cancel', e)}
                        className={iconBtn}
                        title="Cancel pull-out"
                        aria-label={`Cancel pull-out of ${e.name}`}
                    >
                        <Undo2 className="size-3.5" />
                    </button>
                </>
            )}
            <button type="button" onClick={() => onHistory(e)} className={iconBtn} title="History" aria-label={`History of ${e.name}`}>
                <History className="size-3.5" />
            </button>
            {can.edit && (
                <button type="button" onClick={() => onEdit(e)} className={iconBtn} title="Edit" aria-label={`Edit ${e.name}`}>
                    <Pencil className="size-3.5" />
                </button>
            )}
            {can.delete && (
                <button
                    type="button"
                    onClick={() => onDelete(e)}
                    className={`${iconBtn} hover:!bg-red-50 hover:!text-red-600`}
                    title="Delete"
                    aria-label={`Delete ${e.name}`}
                >
                    <Trash2 className="size-3.5" />
                </button>
            )}
        </div>
    );
}