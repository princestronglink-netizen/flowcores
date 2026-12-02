import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/Components/ui/table';
import ActionMenu from '@/Components/ActionMenu';
import { EmptyState, Pill } from '@/Components/Index';
import { Ban, Check, Trash2 } from 'lucide-react';
import { currency } from '@/Components/ui/kit';

const TONE = { draft: 'slate', confirmed: 'emerald', cancelled: 'red' };

export default function ClientPurchaseOrderTable({
    rows,
    statuses,
    canConfirm,
    canEdit,
    canDelete,
    canViewAmounts,
    showActions,
    onConfirm,
    onCancel,
    onDelete,
    emptyTitle,
    emptyHint,
}) {
    const colSpan = 4 + (canViewAmounts ? 1 : 0) + (showActions ? 1 : 0);

    const units = (p) => p.items.reduce((s, i) => s + i.quantity, 0);

    /** Client reference line, shared by both layouts. */
    const reference = (p) =>
        p.client_po_number ? (
            <>Client ref {p.client_po_number}{p.client_po_date ? ` · ${p.client_po_date}` : ''}</>
        ) : (
            <span className="text-amber-600">Entered when you confirm</span>
        );

    /**
     * Menu items for one client PO (shown in a dropdown on both layouts).
     * Confirm and Cancel only apply to drafts; Delete to drafts and cancelled POs.
     * Confirmed POs are frozen, so they have no actions and no menu.
     */
    const buildActions = (p) => {
        const items = [];

        if (canConfirm && p.status === 'draft') {
            items.push({ key: 'confirm', label: 'Confirm', icon: Check, onClick: () => onConfirm(p) });
        }
        if (canEdit && p.status === 'draft') {
            items.push({ key: 'cancel', label: 'Cancel PO', icon: Ban, onClick: () => onCancel(p) });
        }
        if (canDelete && ['draft', 'cancelled'].includes(p.status)) {
            items.push({
                key: 'delete',
                label: 'Delete',
                icon: Trash2,
                danger: true,
                separatorBefore: items.length > 0,
                onClick: () => onDelete(p),
            });
        }

        return items;
    };

    return (
        <>
            {/* ---------- Phones & small tablets: one card per client PO ---------- */}
            <div className="md:hidden">
                {rows.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white py-6">
                        <EmptyState title={emptyTitle} hint={emptyHint} />
                    </div>
                ) : (
                    <ul className="space-y-3">
                        {rows.map((p) => {
                            const actions = showActions ? buildActions(p) : [];

                            return (
                                <li key={p.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="break-words font-semibold text-slate-900">{p.cpo_number}</p>
                                            <p className="break-words text-xs text-slate-500">{reference(p)}</p>
                                            {p.transaction && (
                                                <p className="break-words text-xs text-slate-500">For {p.transaction.name}</p>
                                            )}
                                        </div>
                                        <Pill tone={TONE[p.status] ?? 'slate'}>{statuses[p.status]}</Pill>
                                    </div>

                                    <dl className="mt-3 space-y-1.5 text-sm">
                                        <div className="flex justify-between gap-3">
                                            <dt className="shrink-0 text-slate-500">Client</dt>
                                            <dd className="min-w-0 break-words text-right text-slate-900">
                                                {p.client?.client_name ?? '—'}
                                                {p.contact_person?.contact_person && (
                                                    <span className="block text-xs text-slate-500">{p.contact_person.contact_person}</span>
                                                )}
                                            </dd>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <dt className="text-slate-500">Units</dt>
                                            <dd className="tabular-nums text-slate-900">{units(p)}</dd>
                                        </div>
                                        {canViewAmounts && (
                                            <div className="flex justify-between gap-3">
                                                <dt className="text-slate-500">Total</dt>
                                                <dd className="font-semibold tabular-nums text-slate-900">{currency(p.amount)}</dd>
                                            </div>
                                        )}
                                    </dl>

                                    {actions.length > 0 && (
                                        <div className="mt-3 border-t border-slate-100 pt-3">
                                            <ActionMenu items={actions} mobile />
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>

            {/* ---------- md and up: the regular table ---------- */}
            <div className="hidden overflow-x-auto md:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Client PO</TableHead>
                            <TableHead>Client</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Units</TableHead>
                            {canViewAmounts && <TableHead className="text-right">Total</TableHead>}
                            {showActions && <TableHead className="text-right">Actions</TableHead>}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rows.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={colSpan}>
                                    <EmptyState title={emptyTitle} hint={emptyHint} />
                                </TableCell>
                            </TableRow>
                        ) : (
                            rows.map((p) => (
                                <TableRow key={p.id}>
                                    <TableCell>
                                        <p className="font-medium text-slate-900">{p.cpo_number}</p>
                                        <p className="text-xs text-slate-500">{reference(p)}</p>
                                        {p.transaction && <p className="text-xs text-slate-500">For {p.transaction.name}</p>}
                                    </TableCell>
                                    <TableCell>
                                        <p>{p.client?.client_name ?? '—'}</p>
                                        <p className="text-xs text-slate-500">{p.contact_person?.contact_person ?? ''}</p>
                                    </TableCell>
                                    <TableCell>
                                        <Pill tone={TONE[p.status] ?? 'slate'}>{statuses[p.status]}</Pill>
                                    </TableCell>
                                    <TableCell className="text-right tabular-nums">{units(p)}</TableCell>
                                    {canViewAmounts && (
                                        <TableCell className="text-right font-medium tabular-nums">{currency(p.amount)}</TableCell>
                                    )}
                                    {showActions && (
                                        <TableCell>
                                            <div className="flex justify-end">
                                                <ActionMenu items={buildActions(p)} />
                                            </div>
                                        </TableCell>
                                    )}
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </div>
        </>
    );
}