import { Fragment } from 'react';
import { Link } from '@inertiajs/react';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/Components/ui/table';
import ActionMenu from '@/Components/ActionMenu';
import { EmptyState } from '@/Components/Index';
import { cx } from '@/Components/ui/kit';
import { AlertTriangle, ChevronDown, ChevronRight, MapPin, Pencil, ScrollText, Trash2 } from 'lucide-react';
import { COLUMNS, columnOf, conditionMeta, locationText } from './equipmentMeta';
import { dateText, specText } from './EquipmentParts';

const initials = (name) => (name || '?').trim().slice(0, 2).toUpperCase();

const ARCHIVED = { id: 'disposed', label: 'Disposed', badge: 'bg-slate-200 text-slate-700' };

/** Board column of a unit, or "Disposed" for archived units. */
const statusOf = (e) => (e.disposed_at ? ARCHIVED : COLUMNS.find((c) => c.id === columnOf(e)) ?? ARCHIVED);

function Badges({ e }) {
    const s = statusOf(e);
    const c = conditionMeta(e.condition);

    return (
        <div className="flex flex-wrap items-center gap-1.5">
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${s.badge}`}>{s.label}</span>
            {/* "For disposal" already says it */}
            {s.id !== 'disposal' && <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${c.tone}`}>{c.label}</span>}
        </div>
    );
}

function PullOutLine({ e }) {
    if (e.disposed_at || e.pull_out_status !== 'for_pull_out') return null;

    return (
        <p className={cx('mt-1 flex items-center gap-1 text-xs font-medium', e.is_pull_out_overdue ? 'text-red-600' : 'text-amber-700')}>
            {e.is_pull_out_overdue && <AlertTriangle className="size-3 shrink-0" />}
            <span className="truncate">
                {e.pull_out_due_date
                    ? `${e.is_pull_out_overdue ? 'Overdue · was due' : 'Pull out by'} ${dateText(e.pull_out_due_date)}`
                    : 'No due date'}
            </span>
        </p>
    );
}

function Meta({ label, children }) {
    const empty = children === null || children === undefined || children === '' || children === false;
    return (
        <div className="min-w-0">
            <dt className="text-xs font-semibold uppercase tracking-wider text-[#6b84a8]">{label}</dt>
            <dd className="mt-1 break-words text-sm text-slate-900">{empty ? '—' : children}</dd>
        </div>
    );
}

/** The expanded panel: everything about one unit. */
function Details({ e, canLedger }) {
    const needs = e.pull_out_status === 'for_pull_out';

    return (
        <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-4">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 lg:grid-cols-4">
                <Meta label="Property tag">{e.property_tag}</Meta>
                <Meta label="Brand">{e.brand}</Meta>
                <Meta label="Model">{e.model}</Meta>
                <Meta label="Serial number">{e.serial_number}</Meta>
                <Meta label="Location">{locationText(e)}</Meta>
                {needs && <Meta label="Pull out by">{e.pull_out_due_date ? dateText(e.pull_out_due_date) : 'No due date'}</Meta>}
                {needs && <Meta label="Pull-out reason">{e.pull_out_reason}</Meta>}
                {e.pull_out_status === 'pulled_out' && <Meta label="Pulled out">{e.pulled_out_at ? dateText(e.pulled_out_at) : null}</Meta>}
                {e.disposed_at && <Meta label="Disposed">{dateText(e.disposed_at)}</Meta>}
                <Meta label="Added">{e.created_at ? dateText(e.created_at) : null}</Meta>
            </dl>

            {e.remarks && (
                <div className="rounded-lg border border-slate-200 px-3 py-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#6b84a8]">Remarks</p>
                    <p className="mt-1 whitespace-pre-line text-sm text-slate-800">{e.remarks}</p>
                </div>
            )}

            {canLedger && (
                <Link
                    href={route('equipment-ledger.index', { unit: e.id })}
                    className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-[#667292] hover:underline sm:min-h-0"
                >
                    <ScrollText className="size-4" />
                    View history of this unit
                </Link>
            )}
        </div>
    );
}

export default function EquipmentListTable({ rows, canEdit, canDelete, canLedger, openIds, onToggle, onEdit, onDelete, emptyTitle, emptyHint }) {
    const showActions = canEdit || canDelete || canLedger;
    const colSpan = 4 + (showActions ? 1 : 0);

    /** Dropdown menu of one unit. Each entry only shows for users who have that permission. */
    const buildActions = (e) => {
        const items = [];

        if (canLedger) {
            items.push({ key: 'history', label: 'View history', icon: ScrollText, href: route('equipment-ledger.index', { unit: e.id }) });
        }
        if (canEdit) {
            items.push({ key: 'edit', label: 'Edit details', icon: Pencil, onClick: () => onEdit(e) });
        }
        if (canDelete) {
            items.push({
                key: 'delete',
                label: 'Delete',
                icon: Trash2,
                danger: true,
                separatorBefore: items.length > 0,
                onClick: () => onDelete(e),
            });
        }

        return items;
    };

    return (
        <>
            {/* ---------- Phones & small tablets: one card per unit ---------- */}
            <div className="md:hidden">
                {rows.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white py-6">
                        <EmptyState title={emptyTitle} hint={emptyHint} />
                    </div>
                ) : (
                    <ul className="space-y-3">
                        {rows.map((e) => {
                            const open = openIds.has(e.id);

                            return (
                                <li key={e.id} className={cx('rounded-xl border bg-white shadow-sm', e.is_pull_out_overdue ? 'border-red-300' : 'border-slate-200')}>
                                    <button
                                        type="button"
                                        onClick={() => onToggle(e.id)}
                                        aria-expanded={open}
                                        aria-label={open ? `Hide ${e.name}` : `Show ${e.name}`}
                                        className="flex min-h-14 w-full items-start gap-3 p-4 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#667292]/40"
                                    >
                                        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-sm font-semibold text-slate-600">
                                            {initials(e.name)}
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block break-words font-semibold text-slate-900">{e.name}</span>
                                            <span className="mt-0.5 block break-words text-xs text-slate-500">{specText(e)}</span>
                                            <span className="mt-2 block">
                                                <Badges e={e} />
                                            </span>
                                            <span className="mt-1.5 flex items-center gap-1 text-xs text-slate-600">
                                                <MapPin className="size-3 shrink-0 text-slate-400" />
                                                <span className="min-w-0 truncate">{locationText(e)}</span>
                                            </span>
                                            <PullOutLine e={e} />
                                        </span>
                                        {open ? <ChevronDown className="size-5 shrink-0 text-slate-400" /> : <ChevronRight className="size-5 shrink-0 text-slate-400" />}
                                    </button>

                                    {open && (
                                        <div className="border-t border-slate-100 bg-slate-50 p-3">
                                            <Details e={e} canLedger={canLedger} />
                                        </div>
                                    )}

                                    {showActions && (
                                        <div className="border-t border-slate-100 p-3">
                                            <ActionMenu items={buildActions(e)} mobile />
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>

            {/* ---------- md and up: the table ---------- */}
            <div className="hidden overflow-x-auto md:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="w-10" />
                            <TableHead>Equipment</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="hidden lg:table-cell">Location</TableHead>
                            {showActions && <TableHead className="text-right">Actions</TableHead>}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rows.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={colSpan}>
                                    <EmptyState title={emptyTitle} hint={emptyHint} />
                                </TableCell>
                            </TableRow>
                        )}

                        {rows.map((e) => {
                            const open = openIds.has(e.id);

                            return (
                                <Fragment key={e.id}>
                                    <TableRow className={cx(open && 'bg-slate-50', e.is_pull_out_overdue && 'bg-red-50/60')}>
                                        <TableCell className="w-10 pr-0">
                                            <button
                                                type="button"
                                                onClick={() => onToggle(e.id)}
                                                aria-expanded={open}
                                                aria-label={open ? `Hide ${e.name}` : `Show ${e.name}`}
                                                className="flex size-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#667292]/40"
                                            >
                                                {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                                            </button>
                                        </TableCell>

                                        <TableCell>
                                            <button type="button" onClick={() => onToggle(e.id)} className="flex min-w-0 items-center gap-3 text-left">
                                                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold text-slate-600">
                                                    {initials(e.name)}
                                                </span>
                                                <span className="min-w-0">
                                                    <span className="block truncate font-medium text-slate-900">{e.name}</span>
                                                    <span className="block max-w-xs truncate text-xs text-slate-500">{specText(e)}</span>
                                                </span>
                                            </button>
                                        </TableCell>

                                        <TableCell>
                                            <Badges e={e} />
                                            <PullOutLine e={e} />
                                        </TableCell>

                                        <TableCell className="hidden lg:table-cell">
                                            <span className="text-sm text-slate-700">{locationText(e)}</span>
                                        </TableCell>

                                        {showActions && (
                                            <TableCell>
                                                <div className="flex justify-end">
                                                    <ActionMenu items={buildActions(e)} />
                                                </div>
                                            </TableCell>
                                        )}
                                    </TableRow>

                                    {open && (
                                        <TableRow className="bg-slate-50 hover:bg-slate-50">
                                            <TableCell colSpan={colSpan} className="px-4 pb-4 pt-0">
                                                <Details e={e} canLedger={canLedger} />
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </Fragment>
                            );
                        })}
                    </TableBody>
                </Table>
            </div>
        </>
    );
}