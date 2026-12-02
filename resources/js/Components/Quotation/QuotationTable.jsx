import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/Components/ui/table';
import ActionMenu from '@/Components/ActionMenu';
import { EmptyState, Pill } from '@/Components/Index';
import { Pencil, Printer } from 'lucide-react';
import { currency } from '@/Components/ui/kit';

export default function QuotationTable({ rows, canPrint, canEdit, canViewAmounts, emptyTitle, emptyHint }) {
    // Client PO confirmed (t.po_confirmed): the quotation is locked, so Edit is hidden (the server refuses it too).
    // A row with a confirmed PO has no Edit, so the Actions column still shows when printing is allowed.
    const showActions = canPrint || canEdit;

    // Menu items for one quotation. Edit is hidden once the client PO is confirmed.
    const buildActions = (t) => {
        const items = [];
        if (canPrint) {
            items.push({ key: 'print', label: 'Print', icon: Printer, href: route('transactions.quotation.print', t.id), external: true });
        }
        if (canEdit && !t.po_confirmed) {
            items.push({ key: 'edit', label: 'Edit', icon: Pencil, href: route('transactions.edit', t.id) });
        }
        return items;
    };
    const colSpan = 4 + (canViewAmounts ? 1 : 0) + (showActions ? 1 : 0);

    return (
        <>
            {/* ---------- Phones & small tablets: one card per quotation ---------- */}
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
                                        <p className="break-words font-semibold text-slate-900">{t.quotation_number}</p>
                                        <p className="break-words text-xs text-slate-500">{t.name}</p>
                                    </div>
                                    {canViewAmounts && (
                                        <p className="shrink-0 text-right text-base font-semibold tabular-nums text-slate-900">
                                            {currency(t.amount)}
                                        </p>
                                    )}
                                </div>

                                <div className="mt-2 flex flex-wrap gap-1">
                                    <Pill tone={t.version > 0 ? 'amber' : 'slate'}>{t.version_label}</Pill>
                                    {t.po_confirmed && <Pill tone="emerald">PO confirmed</Pill>}
                                </div>

                                <dl className="mt-3 space-y-1.5 text-sm">
                                    <div className="flex justify-between gap-3">
                                        <dt className="shrink-0 text-slate-500">Client</dt>
                                        <dd className="min-w-0 break-words text-right text-slate-900">
                                            {t.client?.client_name ?? '—'}
                                            {t.contact_person?.contact_person && (
                                                <span className="block text-xs text-slate-500">{t.contact_person.contact_person}</span>
                                            )}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-3">
                                        <dt className="shrink-0 text-slate-500">Prepared by</dt>
                                        <dd className="min-w-0 break-words text-right text-slate-900">
                                            {t.prepared_by ?? '—'}
                                            {t.prepared_by_position && (
                                                <span className="block text-xs text-slate-500">{t.prepared_by_position}</span>
                                            )}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-3">
                                        <dt className="shrink-0 text-slate-500">Stage</dt>
                                        <dd className="min-w-0 text-right text-slate-900">
                                            {t.stage?.stage_name ?? '—'}
                                            <span className="block text-xs capitalize text-slate-500">{t.status}</span>
                                        </dd>
                                    </div>
                                </dl>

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

            {/* ---------- md and up: the regular table ---------- */}
            <div className="hidden overflow-x-auto md:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Quotation</TableHead>
                            <TableHead>Client</TableHead>
                            <TableHead>Prepared by</TableHead>
                            <TableHead>Stage</TableHead>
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
                                        <p className="font-medium text-slate-900">{t.quotation_number}</p>
                                        <p className="text-xs text-slate-500">{t.name}</p>
                                        <div className="mt-1 flex flex-wrap gap-1">
                                            <Pill tone={t.version > 0 ? 'amber' : 'slate'}>{t.version_label}</Pill>
                                            {t.po_confirmed && <Pill tone="emerald">PO confirmed</Pill>}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <p>{t.client?.client_name ?? '—'}</p>
                                        <p className="text-xs text-slate-500">{t.contact_person?.contact_person ?? ''}</p>
                                    </TableCell>
                                    <TableCell>
                                        <p>{t.prepared_by ?? '—'}</p>
                                        <p className="text-xs text-slate-500">{t.prepared_by_position ?? ''}</p>
                                    </TableCell>
                                    <TableCell>
                                        <p>{t.stage?.stage_name ?? '—'}</p>
                                        <p className="text-xs capitalize text-slate-500">{t.status}</p>
                                    </TableCell>
                                    {canViewAmounts && (
                                        <TableCell className="text-right font-medium tabular-nums">{currency(t.amount)}</TableCell>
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