import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/Components/ui/table';
import { Button } from '@/Components/ui/Button';
import { Pill, RowActions } from '@/Components/Index';
import { Link } from '@inertiajs/react';
import { SlidersHorizontal } from 'lucide-react';
import { Fragment } from 'react';
import { STATUS_LABEL, TONE, specOf, statusOf, stockOf } from '@/Components/Item/itemStock';

const REORDER_HINT = 'Reorder when stock reaches this level. Based on 30-day average demand × (lead time + safety days)';

/** The sizes of one item (shown when its row is expanded). */
export default function ItemVariantTable({ item, variants, total, canEdit }) {
    const multiBrand = item.brands.length > 1;

    return (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <p className="px-4 py-2 text-xs text-slate-500">
                {variants.length} {variants.length === 1 ? 'variant' : 'variants'} · {total} in stock
            </p>

            {item.brands.length === 0 ? (
                <p className="border-t border-slate-100 px-4 py-4 text-xs text-slate-500">
                    No brands or variants yet.{canEdit ? ' Use Edit to add them.' : ''}
                </p>
            ) : (
                <>
                    {/* Phones: one compact card per size */}
                    <div className="border-t border-slate-100 md:hidden">
                        {item.brands.map((b) => (
                            <div key={b.id}>
                                {multiBrand && (
                                    <p className="bg-slate-50 px-4 py-1.5 text-xs font-semibold text-slate-600">{b.brand_name}</p>
                                )}
                                <ul className="divide-y divide-slate-100">
                                    {b.variants.map((v) => {
                                        const st = statusOf(v);
                                        const reorder = Number(v.reorder_point) > 0 ? v.reorder_point : null;
                                        return (
                                            <li key={v.id} className="flex items-center gap-3 px-4 py-3">
                                                <div className="min-w-0 flex-1">
                                                    <Pill>{specOf(v)}</Pill>
                                                    <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                                                        <span className="inline-flex items-center gap-1.5">
                                                            <Pill tone={TONE[st]} className="font-semibold tabular-nums">
                                                                {stockOf(v)}
                                                            </Pill>
                                                            {st !== 'ok' && <span>{STATUS_LABEL[st]}</span>}
                                                        </span>
                                                        <span title={REORDER_HINT}>
                                                            Reorder at <b className="tabular-nums text-slate-700">{reorder ?? '—'}</b>
                                                        </span>
                                                    </p>
                                                </div>
                                                <Link href={route('stock-adjust.index', { variant: v.id })} className="shrink-0">
                                                    <Button variant="outline" className="min-h-11 gap-2" aria-label="Adjust stock">
                                                        <SlidersHorizontal className="h-4 w-4" />
                                                        <span className="text-sm">Adjust</span>
                                                    </Button>
                                                </Link>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </div>
                        ))}
                    </div>

                    {/* md and up: table */}
                    <div className="hidden overflow-x-auto md:block">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Variant</TableHead>
                                    <TableHead>Stock</TableHead>
                                    <TableHead title={REORDER_HINT}>Reorder point</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {item.brands.map((b) => (
                                    <Fragment key={b.id}>
                                        {multiBrand && (
                                            <TableRow className="bg-slate-50 hover:bg-slate-50">
                                                <TableCell colSpan={4} className="py-1.5 text-xs font-semibold text-slate-600">
                                                    {b.brand_name}
                                                </TableCell>
                                            </TableRow>
                                        )}
                                        {b.variants.map((v) => {
                                            const st = statusOf(v);
                                            return (
                                                <TableRow key={v.id}>
                                                    <TableCell>
                                                        <Pill>{specOf(v)}</Pill>
                                                    </TableCell>
                                                    <TableCell>
                                                        <span className="flex items-center gap-2">
                                                            <Pill tone={TONE[st]} className="font-semibold tabular-nums">
                                                                {stockOf(v)}
                                                            </Pill>
                                                            {st !== 'ok' && <span className="text-xs text-slate-500">{STATUS_LABEL[st]}</span>}
                                                        </span>
                                                    </TableCell>
                                                    <TableCell className="tabular-nums">
                                                        {Number(v.reorder_point) > 0 ? v.reorder_point : '—'}
                                                    </TableCell>
                                                    <TableCell>
                                                        <RowActions>
                                                            <Link href={route('stock-adjust.index', { variant: v.id })}>
                                                                <Button variant="outline" size="icon" aria-label="Adjust stock" title="Adjust stock">
                                                                    <SlidersHorizontal className="h-4 w-4" />
                                                                </Button>
                                                            </Link>
                                                        </RowActions>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </Fragment>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </>
            )}
        </div>
    );
}