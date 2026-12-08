import { useEffect, useRef, useState } from 'react';
import { DndContext, DragOverlay, MouseSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core';
import { AlertTriangle, Archive, CalendarDays, Inbox, MapPin, PackageCheck, Truck, Wrench } from 'lucide-react';
import { COLUMNS, columnOf, conditionMeta, locationText, mayMoveTo } from './equipmentMeta';
import { dateText, specText } from './EquipmentParts';

const cx = (...a) => a.filter(Boolean).join(' ');

/**
 * What dropping a card on a column / zone means. It uses the same actions as the card buttons.
 * Returns null (nothing to do), { notice } (not allowed, say why) or { kind, condition? }:
 *   kind = issue | transfer | request | complete | cancel | dispose
 *
 * Nothing changes by itself: a drop only OPENS the modal (with a suggestion filled in).
 * The user confirms or changes it there.
 *
 * Targets: stock | client | needs | disposal (columns), service | disposed (zones under the board).
 * Flow: At client -> Needs pull-out -> Pulled out -> (Service | For disposal).
 * A unit stays in "Pulled out" until the user moves it. It can only go to Service or For disposal.
 * Service / For disposal are never reachable from a client or from "Needs pull-out".
 */
export function planMove(e, from, to, can) {
    if (from === to) return null;

    const deny = (notice) => ({ notice });
    const label = (c) => COLUMNS.find((x) => x.id === c)?.label ?? (c === 'service' ? 'Service' : 'Disposed');
    const need = (col) => (mayMoveTo(can, col) ? null : deny(`You don't have permission to move equipment to "${label(col)}".`));
    // Suggested condition for the modal. Only used when the user drops on that target.
    const suggest = { stock: 'new', service: 'service_unit', disposal: 'for_disposal' };

    // Disposed = archived. Only units already marked "For disposal" can go there.
    if (to === 'disposed') {
        if (from !== 'disposal') return deny('Only equipment in "For disposal" can be disposed.');
        return need('disposed') ?? { kind: 'dispose' };
    }

    // Waiting to be pulled out: cancel it, or confirm it is out ("Pulled out"). Nothing else.
    if (from === 'needs') {
        if (to === 'client') return need('client') ?? { kind: 'cancel' };
        if (to === 'pulled') return need('needs') ?? { kind: 'complete' }; // condition stays as it is
        return deny(`Pull it out first: drop it on "Pulled out" and confirm. Then move it to "${label(to)}".`);
    }

    // Pulled out: it can ONLY go to Service or For disposal. The modal opens, nothing is saved until confirmed.
    if (from === 'pulled') {
        if (to === 'service' || to === 'disposal') return need(to) ?? { kind: 'transfer', condition: suggest[to] };
        return deny('A pulled-out unit can only go to "Service" or "For disposal".');
    }

    // At a client
    if (from === 'client') {
        if (to === 'needs') return need('needs') ?? { kind: 'request' };
        return deny('This equipment is at a client site. Drop it on "Needs pull-out" first.');
    }

    // In stock / for disposal
    if (to === 'needs') return deny('Only equipment at a client site can be pulled out.');
    if (to === 'pulled') return deny('Only equipment waiting in "Needs pull-out" can be marked as pulled out.');
    if (to === 'client') {
        if (from === 'disposal') return deny('Equipment for disposal cannot be issued to a site.');
        return need('client') ?? { kind: 'issue' };
    }
    if (to === 'service' && e.condition === 'service_unit') return deny('This unit is already a service unit.');

    return need(to) ?? { kind: 'transfer', condition: suggest[to] };
}

/** The one button a card shows, based on its column. */
function primaryAction(col, e, can) {
    if (col === 'stock' && mayMoveTo(can, 'client') && e.condition !== 'for_disposal')
        return { kind: 'issue', label: 'Issue to site', Icon: Truck, style: 'bg-[#667292] text-white hover:bg-[#3a4157]' };
    if (col === 'disposal' && mayMoveTo(can, 'disposed'))
        return { kind: 'dispose', label: 'Mark disposed', Icon: Archive, style: 'border border-red-300 bg-red-50 text-red-700 hover:bg-red-100' };
    // At client: no button. Drag the card to "Needs pull-out" to request one.
    // Pulled out: no button. Drag the card to Service or For disposal.
    if (col === 'needs' && mayMoveTo(can, 'needs'))
        return { kind: 'complete', label: 'Mark pulled out', Icon: PackageCheck, style: 'bg-[#667292] text-white hover:bg-[#3a4157]' };
    return null;
}

/** Card content. Used in the column and in the drag overlay. */
function CardBody({ e, col }) {
    const c = conditionMeta(e.condition);
    // The "For disposal" column already says it, so the badge only adds information elsewhere.
    const showCondition = col !== 'disposal';

    return (
        <>
            <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900 sm:text-[13px]">{e.name}</p>
                {showCondition && <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${c.tone}`}>{c.label}</span>}
            </div>
            <p className="truncate text-[13px] text-slate-500 sm:text-xs">{specText(e)}</p>
            <p className="mt-1 flex items-center gap-1 text-[13px] text-slate-600 sm:text-xs">
                <MapPin className="size-3 shrink-0 text-slate-400" />
                <span className="min-w-0 truncate">{locationText(e)}</span>
            </p>

            {col === 'needs' && (
                <p
                    className={cx(
                        'mt-1.5 flex items-center gap-1 text-xs font-medium sm:text-[11px]',
                        e.is_pull_out_overdue ? 'text-red-600' : 'text-amber-700',
                    )}
                >
                    {e.is_pull_out_overdue && <AlertTriangle className="size-3 shrink-0" />}
                    <span className="truncate">
                        {e.pull_out_due_date
                            ? `${e.is_pull_out_overdue ? 'Overdue · was due' : 'Pull out by'} ${dateText(e.pull_out_due_date)}`
                            : 'No due date'}
                        {e.pull_out_reason && ` · ${e.pull_out_reason}`}
                    </span>
                </p>
            )}

            {col !== 'needs' && e.pull_out_status === 'pulled_out' && e.pulled_out_at && (
                <p className="mt-1.5 text-xs font-medium text-emerald-700 sm:text-[11px]">Pulled out {dateText(e.pulled_out_at)}</p>
            )}
        </>
    );
}

function Card({ e, col, can, onAction, onOpen }) {
    const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: `eq-${e.id}` });
    const action = primaryAction(col, e, can);
    const stop = (ev) => ev.stopPropagation(); // don't start a drag from the button

    return (
        <div
            ref={setNodeRef}
            {...listeners}
            {...attributes}
            onClick={(ev) => {
                if (isDragging || ev.target.closest('button')) return;
                onOpen?.(e);
            }}
            onKeyDown={(ev) => {
                if (ev.key === 'Enter' && ev.target === ev.currentTarget) onOpen?.(e);
            }}
            className={cx(
                'shrink-0 touch-manipulation select-none cursor-grab rounded-lg border px-3 py-3 transition active:scale-[0.98] active:cursor-grabbing sm:rounded-md sm:px-2.5 sm:py-2 sm:active:scale-100',
                '[-webkit-touch-callout:none] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#667292]/50',
                e.is_pull_out_overdue ? 'border-red-300 bg-red-50 hover:border-red-400' : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm',
                isDragging && 'opacity-30',
            )}
        >
            <CardBody e={e} col={col} />

            {action && (
                <div className="mt-2 flex gap-1.5">
                    <button
                        type="button"
                        onPointerDown={stop}
                        onMouseDown={stop}
                        onTouchStart={stop}
                        onClick={() => onAction(action.kind, e, {})}
                        className={cx(
                            'flex flex-1 items-center justify-center gap-1 rounded px-2 py-2 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#667292]/40 sm:py-1 sm:text-[11px]',
                            action.style,
                        )}
                    >
                        <action.Icon className="size-3.5 sm:size-3" />
                        {action.label}
                    </button>

                    {/* Needs pull-out: change the reason or the date */}
                    {col === 'needs' && mayMoveTo(can, 'needs') && (
                        <button
                            type="button"
                            onPointerDown={stop}
                            onMouseDown={stop}
                            onTouchStart={stop}
                            onClick={() => onAction('editPullOut', e, {})}
                            title="Edit date or reason"
                            aria-label={`Edit pull-out date of ${e.name}`}
                            className="flex w-10 shrink-0 items-center justify-center rounded border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#667292]/40 sm:w-8"
                        >
                            <CalendarDays className="size-3.5" />
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}

function Column({ col, items, dimmed, can, onAction, onOpen }) {
    const { setNodeRef, isOver } = useDroppable({ id: `col-${col.id}` });
    const overdue = items.filter((i) => i.is_pull_out_overdue).length;

    return (
        <div
            ref={setNodeRef}
            className={cx(
                'flex h-full min-h-0 w-[calc(100%-1.5rem)] shrink-0 snap-start snap-always flex-col overflow-hidden rounded-xl bg-slate-50 ring-1 ring-slate-200 transition',
                'sm:w-auto sm:min-w-[16rem] sm:max-w-none sm:flex-1 sm:shrink sm:basis-0',
                isOver && 'bg-[#667292]/10 ring-2 ring-[#667292]',
                dimmed && 'opacity-40',
            )}
        >
            <div className={cx('h-1 shrink-0', col.dot)} />

            <div className="shrink-0 px-3 pb-1.5 pt-2.5">
                <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate text-sm font-semibold text-slate-800">{col.label}</h3>
                    <div className="flex shrink-0 items-center gap-1.5">
                        {overdue > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-red-700">
                                <AlertTriangle className="size-3" />
                                {overdue} overdue
                            </span>
                        )}
                        <span className={cx('rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums', col.badge)}>{items.length}</span>
                    </div>
                </div>
                <p className="text-[11px] text-slate-400">{col.hint}</p>
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-y-contain px-2 pb-2 [scrollbar-width:thin]">
                {items.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed border-slate-200 py-10 text-xs text-slate-400">
                        <Inbox className="size-5" />
                        No equipment here
                    </div>
                ) : (
                    items.map((e) => <Card key={e.id} e={e} col={col.id} can={can} onAction={onAction} onOpen={onOpen} />)
                )}
            </div>
        </div>
    );
}

/** Drop zone under the board (Service, Disposed), like Done deal / Lost deal in the pipeline. */
function Zone({ id, Icon, title, hint, count, dimmed }) {
    const { setNodeRef, isOver } = useDroppable({ id: `col-${id}` });

    return (
        <div
            ref={setNodeRef}
            className={cx(
                'flex min-h-14 flex-1 items-center gap-2 rounded-xl border-2 border-dashed px-3 py-2.5 transition sm:min-h-0 sm:gap-3 sm:px-4',
                isOver ? 'scale-[1.01] border-slate-500 bg-slate-200' : 'border-slate-300 bg-slate-100/60 text-slate-600',
                dimmed && 'opacity-40',
            )}
        >
            <Icon className="size-5 shrink-0" />
            <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{title}</p>
                <p className="hidden truncate text-xs opacity-75 sm:block">{hint}</p>
            </div>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold tabular-nums shadow-sm">{count}</span>
        </div>
    );
}

/**
 * Board view, same layout as the pipeline: tabs on phones, columns side by side on larger screens.
 *   rows                              the units to show (already filtered)
 *   onAction(kind, equipment, plan)   issue | transfer | request | complete | cancel | dispose
 *   onNotice(text)                    shown when a drop is not allowed
 *   onOpen(equipment)                 click on a card
 * Touch screens: press and hold a card to drag it; a normal swipe scrolls the board.
 */
export default function EquipmentBoard({ rows, can, disposedCount = 0, onAction, onNotice, onOpen }) {
    const [active, setActive] = useState(null);
    const boardRef = useRef(null);
    const tabsRef = useRef(null);
    const [activeCol, setActiveCol] = useState(0);

    // Keep the selected tab in view on phones.
    useEffect(() => {
        const bar = tabsRef.current;
        const tab = bar?.children[activeCol];
        if (!tab) return;
        bar.scrollTo({ left: tab.offsetLeft - (bar.clientWidth - tab.offsetWidth) / 2, behavior: 'smooth' });
    }, [activeCol]);

    const sensors = useSensors(
        useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    );

    const byColumn = Object.fromEntries(COLUMNS.map((c) => [c.id, []]));
    rows.forEach((e) => byColumn[columnOf(e)].push(e));

    // Service units live in "In stock", so the Service zone just counts them.
    const serviceCount = rows.filter((e) => columnOf(e) === 'stock' && e.condition === 'service_unit').length;

    const activeFrom = active ? columnOf(active) : null;
    const dimmed = (colId) => {
        if (!active || colId === activeFrom) return false;
        const plan = planMove(active, activeFrom, colId, can);
        return !plan || Boolean(plan.notice);
    };

    const onBoardScroll = (ev) => {
        const el = ev.currentTarget;
        const first = el.firstElementChild;
        if (!first) return;
        const last = COLUMNS.length - 1;
        if (el.scrollLeft > 0 && el.scrollLeft + el.clientWidth >= el.scrollWidth - 2) return setActiveCol(last);
        setActiveCol(Math.min(last, Math.round(el.scrollLeft / (first.offsetWidth + 12))));
    };

    const goTo = (i) => boardRef.current?.children[i]?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });

    const handleDragStart = (ev) => {
        const found = rows.find((e) => `eq-${e.id}` === String(ev.active.id));
        if (found) {
            setActive(found);
            navigator.vibrate?.(15);
        }
    };

    const handleDragEnd = (ev) => {
        const e = active;
        setActive(null);
        if (!e || !ev.over) return;

        const plan = planMove(e, columnOf(e), String(ev.over.id).replace('col-', ''), can);
        if (!plan) return;
        if (plan.notice) return onNotice(plan.notice);

        onAction(plan.kind, e, plan);
    };

    return (
        <>
            {/* Phones: one tab per column */}
            <div className="shrink-0 sm:hidden">
                <div ref={tabsRef} className="flex gap-1.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {COLUMNS.map((c, i) => (
                        <button
                            key={c.id}
                            type="button"
                            onClick={() => goTo(i)}
                            aria-current={activeCol === i ? 'true' : undefined}
                            className={cx(
                                'inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-sm font-medium transition',
                                activeCol === i ? 'border-[#667292] bg-[#667292] text-white' : 'border-[#bccad6] bg-white text-[#3a4157]',
                            )}
                        >
                            {c.label}
                            <span className={cx('rounded-full px-1.5 text-xs tabular-nums', activeCol === i ? 'bg-white/25' : 'bg-slate-100 text-slate-600')}>
                                {byColumn[c.id].length}
                            </span>
                        </button>
                    ))}
                </div>
            </div>

            <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd} onDragCancel={() => setActive(null)}>
                <div
                    ref={boardRef}
                    onScroll={onBoardScroll}
                    className={cx(
                        'flex min-h-0 w-full min-w-0 flex-1 items-stretch gap-3 overflow-x-auto overscroll-x-contain [scrollbar-width:none] sm:snap-none sm:gap-4 sm:pb-1 sm:[scrollbar-width:auto] max-sm:[&::-webkit-scrollbar]:hidden',
                        active ? 'snap-none' : 'snap-x snap-mandatory',
                    )}
                >
                    {COLUMNS.map((col) => (
                        <Column key={col.id} col={col} items={byColumn[col.id]} dimmed={dimmed(col.id)} can={can} onAction={onAction} onOpen={onOpen} />
                    ))}
                </div>

                {/* Drop zones under the board */}
                <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:gap-3">
                    <Zone
                        id="service"
                        Icon={Wrench}
                        title="Service"
                        hint='Drop here to mark as service unit. It stays in "In stock"'
                        count={serviceCount}
                        dimmed={dimmed('service')}
                    />
                    <Zone
                        id="disposed"
                        Icon={Archive}
                        title="Disposed"
                        hint='Drop here from "For disposal" to archive it'
                        count={disposedCount}
                        dimmed={dimmed('disposed')}
                    />
                </div>

                <DragOverlay>
                    {active && (
                        <div
                            className={cx(
                                'w-64 max-w-[80vw] rotate-1 rounded-md border px-2.5 py-2 shadow-xl ring-1 ring-black/5',
                                active.is_pull_out_overdue ? 'border-red-300 bg-red-50' : 'border-slate-200 bg-white',
                            )}
                        >
                            <CardBody e={active} col={columnOf(active)} />
                        </div>
                    )}
                </DragOverlay>
            </DndContext>
        </>
    );
}