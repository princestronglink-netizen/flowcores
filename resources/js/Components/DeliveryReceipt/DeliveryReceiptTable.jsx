import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/Components/ui/table';
import { useState } from 'react';
import ActionMenu from '@/Components/ActionMenu';
import ConfirmModal from '@/Components/ConfirmationModal/ConfirmModal';
import { EmptyState, Pill } from '@/Components/Index';
import { router } from '@inertiajs/react';
import { FileCheck2, Paperclip, Printer, Ban, Upload } from 'lucide-react';

const STATUS = {
    pending: { label: 'Waiting for confirmation', tone: 'amber' },
    delivered: { label: 'Delivered', tone: 'sky' },
    cancelled: { label: 'Void', tone: 'slate' },
};

const fmt = (v) => (v ? new Date(v).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '—');

export default function DeliveryReceiptTable({ rows, canPrint, canConfirm, onConfirm, onUploadFile, emptyTitle, emptyHint }) {
    // The DR waiting for the "Void DR" confirmation (null = dialog closed).
    const [voiding, setVoiding] = useState(null);
    const [processing, setProcessing] = useState(false);

    const cancel = (d) => setVoiding(d);

    const confirmVoid = () => {
        if (!voiding || processing) return;
        router.post(route('deliveries.cancel', voiding.id), {}, {
            preserveScroll: true,
            onStart: () => setProcessing(true),
            onFinish: () => {
                setProcessing(false);
                setVoiding(null);
            },
        });
    };

    /**
     * Menu items for one DR (shown in a dropdown on both layouts).
     * Confirm and Void only apply while the DR is waiting for confirmation.
     * Upload / Replace signed copy applies once the DR is delivered.
     * Print and Signed copy open in a new tab. Void is last, in red.
     */
    const buildActions = (d) => {
        const items = [];
        const pending = d.status === 'pending' && canConfirm;
        const delivered = d.status === 'delivered' && canConfirm;

        if (pending) {
            items.push({ key: 'confirm', label: 'Confirm delivery', icon: FileCheck2, onClick: () => onConfirm({ ...d, units: d.units }) });
        }
        if (delivered) {
            items.push({
                key: 'upload',
                label: d.dr_file_url ? 'Replace signed copy' : 'Upload signed copy',
                icon: Upload,
                onClick: () => onUploadFile?.(d),
            });
        }
        if (canPrint && d.status !== 'cancelled' && d.dr_print_url) {
            items.push({ key: 'print', label: 'Print DR', icon: Printer, href: d.dr_print_url, external: true });
        }
        if (d.dr_file_url) {
            items.push({ key: 'signed', label: 'View signed copy', icon: Paperclip, href: d.dr_file_url, external: true });
        }
        if (pending) {
            items.push({
                key: 'void',
                label: 'Void DR',
                icon: Ban,
                danger: true,
                separatorBefore: items.length > 0,
                onClick: () => cancel(d),
            });
        }

        return items;
    };

    /** Delivered but the signed copy is still missing. */
    const needsFile = (d) => d.status === 'delivered' && !d.dr_file_url;

    return (
        <>
            {/* ---------- Phones & small tablets: one card per DR ---------- */}
            <div className="md:hidden">
                {rows.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white py-6">
                        <EmptyState title={emptyTitle} hint={emptyHint} />
                    </div>
                ) : (
                    <ul className="space-y-3">
                        {rows.map((d) => {
                            const s = STATUS[d.status] ?? STATUS.pending;
                            const actions = buildActions(d);

                            return (
                                <li key={d.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="font-semibold tabular-nums text-slate-900">DR {d.dr_number}</p>
                                            <p className="break-words text-xs text-slate-500">{d.transaction?.name}</p>
                                        </div>
                                        <div className="flex shrink-0 flex-col items-end gap-1">
                                            <Pill tone={s.tone}>{s.label}</Pill>
                                            {needsFile(d) && <Pill tone="amber">No signed copy</Pill>}
                                        </div>
                                    </div>

                                    <dl className="mt-3 space-y-1.5 text-sm">
                                        <div className="flex justify-between gap-3">
                                            <dt className="shrink-0 text-slate-500">Client</dt>
                                            <dd className="min-w-0 break-words text-right text-slate-900">
                                                {d.transaction?.client?.client_name ?? '—'}
                                                {d.deliverer?.name && (
                                                    <span className="block text-xs text-slate-500">{d.deliverer.name}</span>
                                                )}
                                            </dd>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <dt className="text-slate-500">Units</dt>
                                            <dd className="tabular-nums text-slate-900">{d.units ?? 0}</dd>
                                        </div>
                                        <div className="flex justify-between gap-3">
                                            <dt className="text-slate-500">Date</dt>
                                            <dd className="text-slate-900">{fmt(d.delivered_at)}</dd>
                                        </div>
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
                            <TableHead>DR no.</TableHead>
                            <TableHead>Client</TableHead>
                            <TableHead className="text-right">Units</TableHead>
                            <TableHead>Date</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rows.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={6}>
                                    <EmptyState title={emptyTitle} hint={emptyHint} />
                                </TableCell>
                            </TableRow>
                        ) : (
                            rows.map((d) => {
                                const s = STATUS[d.status] ?? STATUS.pending;

                                return (
                                    <TableRow key={d.id}>
                                        <TableCell>
                                            <p className="font-medium tabular-nums text-slate-900">{d.dr_number}</p>
                                            <p className="text-xs text-slate-500">{d.transaction?.name}</p>
                                        </TableCell>
                                        <TableCell>
                                            <p>{d.transaction?.client?.client_name ?? '—'}</p>
                                            <p className="text-xs text-slate-500">{d.deliverer?.name ?? ''}</p>
                                        </TableCell>
                                        <TableCell className="text-right tabular-nums">{d.units ?? 0}</TableCell>
                                        <TableCell>{fmt(d.delivered_at)}</TableCell>
                                        <TableCell>
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <Pill tone={s.tone}>{s.label}</Pill>
                                                {needsFile(d) && <Pill tone="amber">No signed copy</Pill>}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex justify-end">
                                                <ActionMenu items={buildActions(d)} />
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                );
                            })
                        )}
                    </TableBody>
                </Table>
            </div>

            <ConfirmModal
                show={Boolean(voiding)}
                onClose={() => !processing && setVoiding(null)}
                onConfirm={confirmVoid}
                title={`Void DR ${voiding?.dr_number ?? ''}?`}
                description="The number stays used and the units can go on a new DR."
                confirmLabel={processing ? 'Voiding…' : 'Void DR'}
                cancelLabel="Cancel"
                variant="danger"
                processing={processing}
            />
        </>
    );
}