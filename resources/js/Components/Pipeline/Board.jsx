import { useDraggable, useDroppable } from '@dnd-kit/core';
import { usePage } from '@inertiajs/react';
import { AlertTriangle, Ban, CheckCircle2, FileCheck2, History, Inbox, Printer, Truck, Undo2, Upload, XCircle } from 'lucide-react';
import { cx, priorityMeta } from '@/Components/ui/kit';

/* Visual parts of the pipeline board. Drag/drop and move logic stays in Pages/Pipeline/Index.jsx. */

export const stageAccents = [
    { dot: 'bg-sky-500', badge: 'bg-sky-100 text-sky-700' },
    { dot: 'bg-violet-500', badge: 'bg-violet-100 text-violet-700' },
    { dot: 'bg-amber-500', badge: 'bg-amber-100 text-amber-700' },
    { dot: 'bg-teal-500', badge: 'bg-teal-100 text-teal-700' },
    { dot: 'bg-fuchsia-500', badge: 'bg-fuchsia-100 text-fuchsia-700' },
];

export const currency = (value) =>
    value == null ? '—' : Number(value).toLocaleString(undefined, { style: 'currency', currency: 'PHP' });

/** Can this user do `key`? Keys come from auth.can in HandleInertiaRequests (the server enforces them again). */
export const useCan = (key) => Boolean(usePage().props.auth?.can?.[key]);

/** Can this user see prices and amounts? (The server also removes them from the data.) */
export const useCanViewAmounts = () => useCan('view_amounts');

/** Unique key per card. */
export const cardKey = (item) => `transaction-${item.id}`;

/** { ordered, delivered, pending } across all lines of a transaction. */
export function deliveryTotals(transaction) {
    const lines = transaction?.items ?? [];
    return {
        ordered: lines.reduce((s, l) => s + Number(l.quantity ?? 0), 0),
        delivered: lines.reduce((s, l) => s + Number(l.delivered_quantity ?? 0), 0),
        pending: lines.reduce((s, l) => s + Number(l.pending_quantity ?? 0), 0),
    };
}

/* ------------------------- days allowed per stage ------------------------- */

const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/**
 * Deadline of a card in its CURRENT stage, or null when the stage has no day limit.
 *
 * Counting starts on the day the card entered the stage and that day counts as day 1:
 *   entered Oct 1, 3 days  -> due Oct 3, overdue from Oct 4
 *   entered Oct 2, 5 days  -> due Oct 6, overdue from Oct 7
 */
export function stageDeadline(item, stage) {
    if (!stage?.max_days || !item?.stage_entered_at) return null;

    const due = dayStart(new Date(item.stage_entered_at));
    due.setDate(due.getDate() + Number(stage.max_days));

    const diff = Math.round((dayStart(new Date()) - due) / 86400000); // > 0 = overdue

    return {
        due,
        overdue: diff > 0,
        daysLate: Math.max(0, diff),
        dueToday: diff === 0,
    };
}

const shortDate = (d) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/**
 * Card content, kept minimal: name + amount on one line, client + small tags on the next.
 * Priority is the coloured bar on the left edge; High / Critical also get a tiny label.
 * The last line shows the stage deadline (red when overdue).
 * Used on the card and on the drag overlay.
 */
export function CardBody({ item, stage }) {
    const canViewAmounts = useCanViewAmounts();
    const p = item.priority ? priorityMeta(item.priority) : null;
    const urgent = item.priority === 'High' || item.priority === 'Critical';
    const clientName = item.client?.client_name;

    const cpos = item.client_purchase_orders ?? [];
    const draftPo = cpos.some((c) => c.status === 'draft');

    const deadline = stageDeadline(item, stage);

    return (
        <>
            <span
                className={cx('absolute inset-y-0 left-0 w-1', p ? p.dot : 'bg-slate-300')}
                title={item.priority ? `${item.priority} priority` : undefined}
                aria-hidden="true"
            />

            <div className="flex items-baseline justify-between gap-2">
                <p className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900 sm:text-[13px]">{item.name}</p>
                {canViewAmounts && (
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-slate-900 sm:text-[13px]">{currency(item.total)}</span>
                )}
            </div>

            <div className="mt-1 flex items-center justify-between gap-2 text-[13px] text-slate-500 sm:mt-0.5 sm:text-xs">
                <p className="min-w-0 flex-1 truncate">{clientName ?? 'No client'}</p>

                <div className="flex shrink-0 items-center gap-1.5">
                    {item.quotation_number && (
                        <span className="text-[11px] tabular-nums text-sky-700">{item.quotation_number}</span>
                    )}
                    {cpos.length > 0 && (
                        <span
                            className={cx('size-1.5 rounded-full', draftPo ? 'bg-amber-500' : 'bg-emerald-500')}
                            title={draftPo ? 'PO to confirm' : 'PO confirmed'}
                        />
                    )}
                    {urgent && (
                        <span
                            className={cx(
                                'text-[10px] font-semibold uppercase tracking-wide',
                                item.priority === 'Critical' ? 'text-red-600' : 'text-orange-600',
                            )}
                        >
                            {item.priority}
                        </span>
                    )}
                </div>
            </div>

            {deadline && (
                <p
                    className={cx(
                        'mt-1.5 flex items-center gap-1 text-xs font-medium sm:mt-1 sm:text-[11px]',
                        deadline.overdue ? 'text-red-600' : deadline.dueToday ? 'text-amber-600' : 'text-slate-400',
                    )}
                    title={`${stage.max_days} ${stage.max_days === 1 ? 'day' : 'days'} allowed in ${stage.stage_name}`}
                >
                    {(deadline.overdue || deadline.dueToday) && <AlertTriangle className="size-3 shrink-0" />}
                    <span className="truncate">
                        {deadline.overdue
                            ? `Overdue by ${deadline.daysLate} ${deadline.daysLate === 1 ? 'day' : 'days'} · was due ${shortDate(deadline.due)}`
                            : deadline.dueToday
                              ? `Due today · ${shortDate(deadline.due)}`
                              : `Due ${shortDate(deadline.due)}`}
                    </span>
                </p>
            )}
        </>
    );
}

export function OverlayCard({ item, stage }) {
    const overdue = stageDeadline(item, stage)?.overdue;

    return (
        <div
            className={cx(
                'relative w-72 max-w-[80vw] rotate-1 overflow-hidden rounded-md border px-2.5 py-2 pl-3.5 shadow-xl ring-1 ring-black/5',
                overdue ? 'border-red-300 bg-red-50' : 'border-slate-200 bg-white',
            )}
        >
            <CardBody item={item} stage={stage} />
        </div>
    );
}

/** One slim line: thin bar + "2/5". */
function DeliveryProgress({ ordered, delivered }) {
    const pct = ordered ? Math.min(100, Math.round((delivered / ordered) * 100)) : 0;
    const bar = delivered <= 0 ? 'bg-slate-300' : delivered < ordered ? 'bg-amber-500' : 'bg-emerald-500';
    const text = delivered <= 0 ? 'Not delivered' : delivered < ordered ? 'Partial' : 'Delivered';

    return (
        <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-500">
            <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-100">
                <div className={cx('h-full rounded-full transition-all', bar)} style={{ width: `${pct}%` }} />
            </div>
            <span className="shrink-0 tabular-nums">
                {text} · {delivered}/{ordered}
            </span>
        </div>
    );
}

/**
 * DRs of a card that need action:
 *   pending DR                       -> Print, Confirm (deducts stock), Void
 *   confirmed DR without signed file -> Upload DR
 * PERMISSION (the server checks again): Confirm / Void / Upload need auth.can.record_delivery.
 */
function PendingDrs({ item, onDeliveryAction }) {
    const mayDeliver = useCan('record_delivery');
    const drs = (item.deliveries ?? []).filter((d) => !d.is_return);
    const pendingDrs = drs.filter((d) => d.status === 'pending');
    // Any DR that is no longer pending, not void, and has no signed copy yet.
    const needFile = drs.filter((d) => d.status !== 'pending' && d.status !== 'cancelled' && !d.dr_file_url);
    if (pendingDrs.length === 0 && needFile.length === 0) return null;

    // Bigger tap targets on phones, compact on larger screens.
    const icon =
        'flex size-9 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 sm:size-6';
    const unitsOf = (d) => (d.items ?? []).reduce((s, i) => s + Number(i.quantity ?? 0), 0);

    return (
        // Clicks, touches and key presses in here must not drag or open the card.
        <ul
            className="mt-2 cursor-default space-y-1"
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
        >
            {pendingDrs.map((d) => {
                const units = unitsOf(d);

                return (
                    <li key={d.id} className="flex items-center gap-1 rounded bg-amber-50 py-1 pl-2 pr-1 ring-1 ring-amber-200">
                        <span className="min-w-0 flex-1 truncate text-[11px] text-amber-800" title="Waiting for confirmation">
                            DR <b className="tabular-nums">{d.dr_number}</b> · {units} {units === 1 ? 'unit' : 'units'}
                        </span>
                        {d.dr_print_url && (
                            <a
                                href={d.dr_print_url}
                                target="_blank"
                                rel="noreferrer"
                                className={icon}
                                aria-label={`Print DR ${d.dr_number}`}
                                title="Print DR"
                            >
                                <Printer className="size-3.5 sm:size-3" />
                            </a>
                        )}
                        {mayDeliver && (
                            <>
                                <button
                                    type="button"
                                    onClick={() => onDeliveryAction(item, 'confirm-dr', { ...d, units })}
                                    className="flex h-9 items-center gap-1 rounded bg-[#667292] px-2.5 text-xs font-medium text-white hover:bg-[#3a4157] sm:h-6 sm:px-1.5 sm:text-[11px]"
                                    title="Confirm delivery and deduct stock"
                                >
                                    <FileCheck2 className="size-3.5 sm:size-3" /> Confirm
                                </button>
                                <button
                                    type="button"
                                    onClick={() => onDeliveryAction(item, 'void-dr', d)}
                                    className={cx(icon, 'hover:!bg-red-50 hover:!text-red-600')}
                                    aria-label={`Void DR ${d.dr_number}`}
                                    title="Void DR"
                                >
                                    <Ban className="size-3.5 sm:size-3" />
                                </button>
                            </>
                        )}
                    </li>
                );
            })}

            {needFile.map((d) => (
                <li key={d.id} className="flex items-center gap-1 rounded bg-sky-50 py-1 pl-2 pr-1 ring-1 ring-sky-200">
                    <span className="min-w-0 flex-1 truncate text-[11px] text-sky-800" title="Delivered, signed copy not uploaded yet">
                        DR <b className="tabular-nums">{d.dr_number}</b> · delivered, no signed copy
                    </span>
                    {mayDeliver && (
                        <button
                            type="button"
                            onClick={() => onDeliveryAction(item, 'upload-dr', d)}
                            className="flex h-9 items-center gap-1 rounded bg-[#667292] px-2.5 text-xs font-medium text-white hover:bg-[#3a4157] sm:h-6 sm:px-1.5 sm:text-[11px]"
                            title="Upload the signed DR"
                        >
                            <Upload className="size-3.5 sm:size-3" /> Upload DR
                        </button>
                    )}
                </li>
            ))}
        </ul>
    );
}

/**
 * stage         → the stage this card is in (used for the days-allowed deadline)
 * showDelivery  → show progress and actions (delivery stage and every stage after it)
 * canDeliver    → only in the delivery stage itself
 * onOpen        → click on the card (not on its buttons, not after a drag) opens the detail modal
 *
 * Touch screens: press and hold the card to drag it (see TouchSensor in Pages/Pipeline/Index.jsx).
 * A normal swipe scrolls the board and the column.
 *
 * The Deliver / Return buttons also need the user's delivery.record / delivery.return permission.
 * History is read-only, so everyone who can see the board can open it.
 */
function TransactionCard({ item, stage, showDelivery = false, canDeliver = false, onDeliveryAction, onOpen }) {
    const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: cardKey(item) });

    const mayDeliver = useCan('record_delivery');
    const mayReturn = useCan('record_return');

    const { ordered, delivered, pending } = deliveryTotals(item);
    const stop = (e) => e.stopPropagation(); // don't start a drag from the buttons
    const noDrag = { onPointerDown: stop, onMouseDown: stop, onTouchStart: stop };
    const hasHistory = (item.deliveries ?? []).length > 0;

    const showDeliver = canDeliver && mayDeliver && delivered + pending < ordered;
    const showReturn = mayReturn && delivered > 0;

    // Past the stage's day limit: the whole card turns red.
    const overdue = Boolean(stageDeadline(item, stage)?.overdue);

    const action =
        'flex items-center justify-center gap-1 rounded px-2 py-2 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#667292]/40 sm:py-1 sm:text-[11px]';

    return (
        <div
            ref={setNodeRef}
            {...listeners}
            {...attributes}
            onClick={(e) => {
                if (isDragging) return;
                if (e.target.closest('button')) return; // Deliver / Return / History buttons
                onOpen?.(item);
            }}
            onKeyDown={(e) => {
                if (e.key === 'Enter' && e.target === e.currentTarget) onOpen?.(item);
            }}
            className={cx(
                'relative shrink-0 touch-manipulation select-none [-webkit-touch-callout:none] cursor-grab overflow-hidden rounded-lg border px-3 py-3 pl-4 transition active:scale-[0.98] sm:rounded-md sm:px-2.5 sm:py-2 sm:pl-3.5 sm:active:scale-100',
                overdue
                    ? 'border-red-300 bg-red-50 hover:border-red-400 hover:shadow-sm'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm',
                'active:cursor-grabbing',
                'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#667292]/50',
                isDragging && 'opacity-30',
            )}
        >
            <CardBody item={item} stage={stage} />

            <PendingDrs item={item} onDeliveryAction={onDeliveryAction} />

            {showDelivery && (
                <>
                    <DeliveryProgress ordered={ordered} delivered={delivered} />

                    {(showDeliver || showReturn || hasHistory) && (
                        <div className="mt-1.5 flex gap-1.5">
                            {showDeliver && (
                                <button
                                    type="button"
                                    {...noDrag}
                                    onClick={() => onDeliveryAction(item, 'deliver')}
                                    className={cx(action, 'flex-1 bg-[#667292] text-white hover:bg-[#3a4157]')}
                                >
                                    <Truck className="size-3.5 sm:size-3" />
                                    {delivered > 0 ? 'Deliver more' : 'Deliver'}
                                </button>
                            )}
                            {showReturn && (
                                <button
                                    type="button"
                                    {...noDrag}
                                    onClick={() => onDeliveryAction(item, 'return')}
                                    className={cx(action, 'flex-1 border border-slate-200 text-slate-600 hover:bg-slate-50')}
                                >
                                    <Undo2 className="size-3.5 sm:size-3" />
                                    Return
                                </button>
                            )}
                            {hasHistory && (
                                <button
                                    type="button"
                                    {...noDrag}
                                    onClick={() => onDeliveryAction(item, 'history')}
                                    aria-label="Delivery history"
                                    title="Delivery history"
                                    className={cx(action, 'border border-slate-200 text-slate-500 hover:bg-slate-50')}
                                >
                                    <History className="size-3.5 sm:size-3" />
                                </button>
                            )}
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

export function StageColumn({
    stage,
    items = [],
    accent,
    disabled = false,
    showDelivery = false,
    onDeliveryAction,
    onOpen,
    emptyText = 'No cards here',
}) {
    const canViewAmounts = useCanViewAmounts();
    const { setNodeRef, isOver } = useDroppable({ id: `stage-${stage.id}`, disabled });
    const stageTotal = items.reduce((s, i) => s + Number(i.total ?? 0), 0);
    const overdueCount = items.filter((i) => stageDeadline(i, stage)?.overdue).length;

    return (
        <div
            ref={setNodeRef}
            className={cx(
                // h-full + min-h-0 keeps the column inside the board height so the card list can scroll
                'flex h-full min-h-0 w-[calc(100%-1.5rem)] shrink-0 snap-start snap-always flex-col overflow-hidden rounded-xl bg-slate-50 ring-1 ring-slate-200 transition',
                'sm:w-auto sm:min-w-[16rem] sm:max-w-none sm:flex-1 sm:shrink sm:basis-0',
                isOver && 'bg-[#667292]/10 ring-2 ring-[#667292]',
                disabled && 'opacity-40',
            )}
        >
            {/* thin accent line on top of every column */}
            <div className={cx('h-1 shrink-0', accent.dot)} />

            <div className="shrink-0 px-3 pb-1.5 pt-2.5">
                <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                        <h3 className="truncate text-sm font-semibold text-slate-800">{stage.stage_name}</h3>
                        {stage.deducts_stock && (
                            <span title="Deliveries are recorded in this stage">
                                <Truck className="size-3.5 shrink-0 text-slate-400" />
                            </span>
                        )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                        {overdueCount > 0 && (
                            <span
                                className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-red-700"
                                title="Cards past the days allowed in this stage"
                            >
                                <AlertTriangle className="size-3" />
                                {overdueCount} overdue
                            </span>
                        )}
                        <span className={cx('rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums', accent.badge)}>
                            {items.length}
                        </span>
                    </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                    {canViewAmounts ? (
                        <p className="text-xs tabular-nums text-slate-400">{items.length > 0 ? currency(stageTotal) : '—'}</p>
                    ) : (
                        <span />
                    )}
                    {stage.max_days ? (
                        <p className="text-[11px] text-slate-400">
                            {stage.max_days} {stage.max_days === 1 ? 'day' : 'days'} allowed
                        </p>
                    ) : null}
                </div>
            </div>

            {/* The card list scrolls on its own when there are many cards */}
            <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-y-contain px-2 pb-2 [scrollbar-width:thin]">
                {items.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-slate-200 py-10 text-xs text-slate-400">
                        <Inbox className="size-5" />
                        {disabled ? 'Can’t move here' : emptyText}
                    </div>
                ) : (
                    items.map((item) => (
                        <TransactionCard
                            key={cardKey(item)}
                            item={item}
                            stage={stage}
                            showDelivery={showDelivery}
                            canDeliver={Boolean(stage.deducts_stock)}
                            onDeliveryAction={onDeliveryAction}
                            onOpen={onOpen}
                        />
                    ))
                )}
            </div>
        </div>
    );
}

const dropZones = {
    done: {
        label: 'Done deal',
        hint: 'Drop here from the final stage',
        Icon: CheckCircle2,
        base: 'border-emerald-200 bg-emerald-50/60 text-emerald-700',
        over: 'border-emerald-500 bg-emerald-100 scale-[1.01]',
    },
    lost: {
        label: 'Lost deal',
        hint: 'Drop here from any stage',
        Icon: XCircle,
        base: 'border-red-200 bg-red-50/60 text-red-700',
        over: 'border-red-500 bg-red-100 scale-[1.01]',
    },
};

export function DealDropZone({ variant, count = 0, disabled = false }) {
    const { label, hint, Icon, base, over } = dropZones[variant];
    const { setNodeRef, isOver } = useDroppable({ id: variant, disabled });

    return (
        <div
            ref={setNodeRef}
            className={cx(
                'flex min-h-14 items-center gap-2 rounded-xl border-2 border-dashed px-3 py-2.5 transition sm:min-h-0 sm:gap-3 sm:px-4',
                isOver ? over : base,
                disabled && 'opacity-40',
            )}
        >
            <Icon className="size-5 shrink-0" />
            <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{label}</p>
                <p className="hidden truncate text-xs opacity-75 sm:block">{hint}</p>
            </div>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold tabular-nums shadow-sm">{count}</span>
        </div>
    );
}