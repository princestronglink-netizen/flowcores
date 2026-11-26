import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/Components/ui/table';
import { Button } from '@/Components/ui/Button';
import { EmptyState, Pill, RowActions } from '@/Components/Index';
import { router } from '@inertiajs/react';
import { FileCheck2, Paperclip, Printer, Ban } from 'lucide-react';

const STATUS = {
    pending: { label: 'Waiting for signed copy', tone: 'amber' },
    delivered: { label: 'Delivered', tone: 'sky' },
    cancelled: { label: 'Void', tone: 'slate' },
};

const fmt = (v) => (v ? new Date(v).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '—');

export default function DeliveryReceiptTable({ rows, canPrint, canConfirm, onConfirm, emptyTitle, emptyHint }) {
    const cancel = (d) => {
        if (!window.confirm(`Void DR ${d.dr_number}? The number stays used and the units can go on a new DR.`)) return;
        router.post(route('deliveries.cancel', d.id), {}, { preserveScroll: true });
    };

    return (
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
                                    <Pill tone={s.tone}>{s.label}</Pill>
                                </TableCell>
                                <TableCell>
                                    <RowActions>
                                        {canPrint && d.status !== 'cancelled' && (
                                            <a href={d.dr_print_url} target="_blank" rel="noreferrer">
                                                <Button variant="outline" size="icon" aria-label="Print DR" title="Print DR">
                                                    <Printer className="h-4 w-4" />
                                                </Button>
                                            </a>
                                        )}
                                        {d.dr_file_url && (
                                            <a href={d.dr_file_url} target="_blank" rel="noreferrer">
                                                <Button variant="outline" size="icon" aria-label="View signed DR" title="View signed DR">
                                                    <Paperclip className="h-4 w-4" />
                                                </Button>
                                            </a>
                                        )}
                                        {d.status === 'pending' && canConfirm && (
                                            <>
                                                <Button variant="brand" onClick={() => onConfirm(d)}>
                                                    <FileCheck2 className="h-4 w-4" /> Confirm
                                                </Button>
                                                <Button
                                                    variant="outline"
                                                    size="icon"
                                                    aria-label="Void DR"
                                                    title="Void DR"
                                                    onClick={() => cancel(d)}
                                                >
                                                    <Ban className="h-4 w-4" />
                                                </Button>
                                            </>
                                        )}
                                    </RowActions>
                                </TableCell>
                            </TableRow>
                        );
                    })
                )}
            </TableBody>
        </Table>
    );
}