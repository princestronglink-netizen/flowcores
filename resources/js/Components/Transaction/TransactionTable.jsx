import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/Components/ui/table';
import ActionMenu from '@/Components/ActionMenu';
import { EmptyState, Pill } from '@/Components/Index';
import { Check, ClipboardCheck, History, Pencil, ReceiptText, Trash2, Truck } from 'lucide-react';
import { PriorityPill, currency } from '@/Components/ui/kit';

const TONE = { open: 'sky', won: 'emerald', lost: 'red' };

// billed_on is a plain date (YYYY-MM-DD): add a time so it isn't shifted by the timezone.
const formatDay = (v) => new Date(`${v}T00:00:00`).toLocaleDateString(undefined, { dateStyle: 'medium' });

/**
 * "Item · Variant" for one line, so two sizes of the same item look different.
 * Uses the saved variant_name, or the live variant label when the line has no saved name.
 */
const lineText = (i) =>
    [i.item_name, i.variant_name ?? i.variant?.label]
        .filter((v) => v && v !== '—')
        .join(' · ');

/** "Billed <date>" / "Not billed" line, shared by the table and the mobile cards. */
function BillingLine({ t }) {
    if (t.status !== 'won') return null;
    return (
        <p
            className={`mt-1 text-xs ${t.billed_on ? 'font-medium text-emerald-700' : 'text-amber-700'}`}
            title={t.billed_on && t.biller ? `Marked by ${t.biller.name}` : undefined}
        >
            {t.billed_on ? `Billed ${formatDay(t.billed_on)}` : 'Not billed'}
            {t.billed_on && t.billing_reference && (
                <span className="block font-normal text-slate-500">{t.billing_reference}</span>
            )}
        </p>
    );
}

export default function TransactionTable({
    rows, canEdit, canDelete, canViewAmounts, canBill,
    onDelete, onHistory, onDeliveries, onBilling,
    emptyTitle, emptyHint,
}) {
    // The history / cross-check buttons are available to everyone, so the Actions column is always there.
    const showActions = true;
    const colSpan = 6 + (canViewAmounts ? 1 : 0) + (showActions ? 1 : 0);

    /**
     * The actions for one transaction, as menu items (shown in a dropdown on both layouts).
     *
     * Client PO confirmed (t.po_confirmed): Edit and Delete are hidden (the server refuses them too).
     * Delete is last, in red, with a divider above it.
     */
    const buildActions = (t) => {
        const items = [];

        if (onHistory) {
            items.push({ key: 'history', label: 'Stage history', icon: History, onClick: () => onHistory(t) });
        }
        if (onDeliveries && (t.delivery_history ?? []).length > 0) {
            items.push({ key: 'deliveries', label: 'Delivery history', icon: Truck, onClick: () => onDeliveries(t) });
        }
        if (t.status === 'won') {
            items.push({ key: 'cross-check', label: 'Cross-check', icon: ClipboardCheck, href: route('transactions.crossCheck', t.id) });
        }
        if (canBill && t.status === 'won') {
            items.push({
                key: 'billing',
                label: t.billed_on ? 'Edit billing' : 'Mark as billed',
                icon: ReceiptText,
                onClick: () => onBilling(t),
            });
        }
        if (canEdit && !t.po_confirmed) {
            items.push({ key: 'edit', label: 'Edit', icon: Pencil, href: route('transactions.edit', t.id) });
        }
        if (canDelete && !t.billed_on && !t.po_confirmed) {
            items.push({ key: 'delete', label: 'Delete', icon: Trash2, danger: true, separatorBefore: items.length > 0, onClick: () => onDelete(t) });
        }

        return items;
    };

    return (
        <>
            {/* ---------- Phones & small tablets: one card per transaction ---------- */}
            <div className="md:hidden">
                {rows.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white py-6">
                        <EmptyState title={emptyTitle} hint={emptyHint} />
                    </div>
                ) : (
                    <ul className="space-y-3">
                        {rows.map((t) => (
                            <li key={t.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <p className="break-words font-semibold text-slate-900">{t.name || '—'}</p>
                                        <p className="mt-0.5 break-words text-sm text-slate-600">
                                            {t.client?.client_name ?? '—'}
                                            {t.contact_person?.contact_person && (
                                                <span className="text-slate-500"> · {t.contact_person.contact_person}</span>
                                            )}
                                        </p>
                                    </div>
                                    {canViewAmounts && (
                                        <p className="shrink-0 text-right text-base font-semibold tabular-nums text-slate-900">
                                            {t.amount != null ? currency(t.amount) : '—'}
                                        </p>
                                    )}
                                </div>

                                <div className="mt-3 flex flex-wrap items-center gap-2">
                                    <Pill tone={TONE[t.status] ?? 'sky'} className="capitalize">{t.status}</Pill>
                                    {t.stage && <Pill tone="brand">{t.stage.stage_name}</Pill>}
                                    <PriorityPill value={t.priority} />
                                    {t.po_confirmed && <Pill tone="emerald">PO confirmed</Pill>}
                                </div>

                                <BillingLine t={t} />

                                <p className="mt-2 line-clamp-2 text-xs text-slate-500">
                                    {t.items?.length ?? 0} {(t.items?.length ?? 0) === 1 ? 'item' : 'items'}
                                    {(t.items ?? []).length > 0 && ` · ${(t.items ?? []).map(lineText).join(', ')}`}
                                    {t.pipeline?.pipeline_name && ` · ${t.pipeline.pipeline_name}`}
                                </p>

                                {showActions && (
                                    <div className="mt-3 border-t border-slate-100 pt-3">
                                        <ActionMenu items={buildActions(t)} mobile />
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {/* ---------- md and up: the regular table (scrolls sideways instead of breaking the page) ---------- */}
            <div className="hidden overflow-x-auto md:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Transaction</TableHead>
                            <TableHead>Client</TableHead>
                            <TableHead>Pipeline stage</TableHead>
                            <TableHead>Priority</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Items</TableHead>
                            {canViewAmounts && <TableHead className="text-right">Amount</TableHead>}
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
                            rows.map((t) => (
                                <TableRow key={t.id}>
                                    <TableCell>
                                        <p className="font-medium text-slate-900">{t.name || '—'}</p>
                                        <p
                                            className="max-w-xs truncate text-xs text-slate-500"
                                            title={(t.items ?? [])
                                                .map((i) => (i.brand_name ? `${lineText(i)} — ${i.brand_name}` : lineText(i)))
                                                .join(', ')}
                                        >
                                            {(t.items ?? []).map(lineText).join(', ') || 'No items'}
                                        </p>
                                    </TableCell>
                                    <TableCell>
                                        <p>{t.client?.client_name ?? '—'}</p>
                                        <p className="text-xs text-slate-500">{t.contact_person?.contact_person ?? ''}</p>
                                    </TableCell>
                                    <TableCell>
                                        {t.stage ? <Pill tone="brand">{t.stage.stage_name}</Pill> : '—'}
                                        <p className="mt-0.5 text-xs text-slate-500">{t.pipeline?.pipeline_name ?? ''}</p>
                                    </TableCell>
                                    <TableCell>
                                        <PriorityPill value={t.priority} />
                                    </TableCell>
                                    <TableCell>
                                        <Pill tone={TONE[t.status] ?? 'sky'} className="capitalize">{t.status}</Pill>
                                        {t.po_confirmed && (
                                            <p className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                                                <Check className="h-3 w-3" /> PO confirmed
                                            </p>
                                        )}
                                        <BillingLine t={t} />
                                    </TableCell>
                                    <TableCell className="text-right tabular-nums">{t.items?.length ?? 0}</TableCell>
                                    {canViewAmounts && (
                                        <TableCell className="text-right font-medium tabular-nums">
                                            {t.amount != null ? currency(t.amount) : '—'}
                                        </TableCell>
                                    )}
                                    {showActions && (
                                        <TableCell>
                                            <div className="flex justify-end">
                                                <ActionMenu items={buildActions(t)} />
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