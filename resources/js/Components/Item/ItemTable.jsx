import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/Components/ui/table';
import ActionMenu from '@/Components/ActionMenu';
import { EmptyState, Pill } from '@/Components/Index';
import ItemVariantTable from '@/Components/Item/ItemVariantTable';
import { STATUS_LABEL, TONE, specOf, statusOf, stockOf } from '@/Components/Item/itemStock';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, ChevronRight, Pencil, Trash2 } from 'lucide-react';
import { Fragment } from 'react';
import { cx } from '@/Components/ui/kit';

const initials = (name) => (name || '?').trim().slice(0, 2).toUpperCase();

/** A clickable column header: first click sorts ascending, the next flips it. */
function SortHead({ column, label, sort, onSort, className, right }) {
    const asc = sort === column;
    const desc = sort === `-${column}`;
    const Icon = asc ? ArrowUp : desc ? ArrowDown : ArrowUpDown;

    return (
        <TableHead className={className} aria-sort={asc ? 'ascending' : desc ? 'descending' : 'none'}>
            <button
                type="button"
                onClick={() => onSort(asc ? `-${column}` : column)}
                className={cx('inline-flex w-full items-center gap-1 uppercase hover:text-slate-900', right && 'justify-end')}
            >
                {label}
                <Icon className={cx('size-3.5', !asc && !desc && 'opacity-40')} />
            </button>
        </TableHead>
    );
}

/** Everything one row needs, computed once so cards and table agree. */
function describe({ item, total, needs }) {
    const multiBrand = item.brands.length > 1;
    const chips = item.brands.flatMap((b) =>
        b.variants.map((v) => ({
            id: v.id,
            label: multiBrand ? `${b.brand_name} ${specOf(v)}` : specOf(v),
            stock: stockOf(v),
            status: statusOf(v),
        })),
    );
    const totalStatus = total <= 0 ? 'out' : needs > 0 ? 'low' : 'ok';
    return { chips, totalStatus };
}

export default function ItemTable({ rows, canEdit, canDelete, openIds, onToggle, onDelete, emptyTitle, emptyHint, sort, onSort }) {
    const showActions = canEdit || canDelete;
    const colSpan = 5 + (showActions ? 1 : 0);

    /**
     * Menu items for one item (shown in a dropdown on both layouts).
     * PERMISSION: Edit only shows for users who can edit items, Delete for users who can delete them.
     * Delete is red, with a divider above it.
     */
    const buildActions = (item) => {
        const items = [];

        if (canEdit) {
            items.push({ key: 'edit', label: 'Edit', icon: Pencil, href: route('items.edit', item.id) });
        }
        if (canDelete) {
            items.push({
                key: 'delete',
                label: 'Delete',
                icon: Trash2,
                danger: true,
                separatorBefore: items.length > 0,
                onClick: () => onDelete(item),
            });
        }

        return items;
    };

    return (
        <>
            {/* ---------- Phones & small tablets: one card per item ---------- */}
            <div className="md:hidden">
                {rows.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white py-6">
                        <EmptyState title={emptyTitle} hint={emptyHint} />
                    </div>
                ) : (
                    <ul className="space-y-3">
                        {rows.map((row) => {
                            const { item, variants, total } = row;
                            const { chips, totalStatus } = describe(row);
                            const open = openIds.has(item.id);
                            const shown = chips.slice(0, 3);

                            return (
                                <li key={item.id} className="rounded-xl border border-slate-200 bg-white shadow-sm">
                                    {/* The whole header is the expand button: big tap target */}
                                    <button
                                        type="button"
                                        onClick={() => onToggle(item.id)}
                                        aria-expanded={open}
                                        aria-label={open ? `Hide ${item.item_name}` : `Show ${item.item_name}`}
                                        className="flex min-h-14 w-full items-start gap-3 p-4 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#667292]/40"
                                    >
                                        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-sm font-semibold text-slate-600">
                                            {initials(item.item_name)}
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className="block break-words font-semibold text-slate-900">{item.item_name}</span>
                                            <span className="mt-0.5 block text-xs text-slate-500">
                                                {item.category?.category_name ?? 'Uncategorized'}
                                            </span>
                                        </span>
                                        <span className="flex shrink-0 items-center gap-1.5">
                                            <Pill tone={TONE[totalStatus]} title={STATUS_LABEL[totalStatus]} className="font-semibold tabular-nums">
                                                {total}
                                            </Pill>
                                            {open ? (
                                                <ChevronDown className="size-5 text-slate-400" />
                                            ) : (
                                                <ChevronRight className="size-5 text-slate-400" />
                                            )}
                                        </span>
                                    </button>

                                    {/* Size chips (collapsed preview) */}
                                    {!open && chips.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5 px-4 pb-3">
                                            {shown.map((c) => (
                                                <Pill key={c.id} tone={c.status === 'ok' ? 'slate' : TONE[c.status]} className="gap-1">
                                                    <b className="font-semibold">{c.label}</b>
                                                    <span className="tabular-nums">{c.stock}</span>
                                                </Pill>
                                            ))}
                                            {chips.length > shown.length && (
                                                <span className="px-1 text-xs leading-6 text-slate-500">+{chips.length - shown.length} more</span>
                                            )}
                                        </div>
                                    )}

                                    {/* Expanded: every size, as cards */}
                                    {open && (
                                        <div className="border-t border-slate-100 bg-slate-50 p-3">
                                            <ItemVariantTable item={item} variants={variants} total={total} canEdit={canEdit} />
                                        </div>
                                    )}

                                    {showActions && (
                                        <div className="border-t border-slate-100 p-3">
                                            <ActionMenu items={buildActions(item)} mobile />
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>

            {/* ---------- md and up: the table (scrolls sideways instead of breaking the page) ---------- */}
            <div className="hidden overflow-x-auto md:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="w-10" />
                            <SortHead column="item" label="Item" sort={sort} onSort={onSort} />
                            <SortHead column="category" label="Category" sort={sort} onSort={onSort} className="hidden lg:table-cell" />
                            <SortHead column="variants" label="Sizes & stock" sort={sort} onSort={onSort} className="hidden lg:table-cell" />
                            <SortHead column="total" label="Total" sort={sort} onSort={onSort} className="text-right" right />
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

                        {rows.map((row) => {
                            const { item, variants, total } = row;
                            const { chips, totalStatus } = describe(row);
                            const open = openIds.has(item.id);
                            const shown = chips.slice(0, 3);

                            return (
                                <Fragment key={item.id}>
                                    <TableRow className={cx(open && 'bg-slate-50')}>
                                        <TableCell className="w-10 pr-0">
                                            <button
                                                type="button"
                                                onClick={() => onToggle(item.id)}
                                                aria-expanded={open}
                                                aria-label={open ? `Hide ${item.item_name}` : `Show ${item.item_name}`}
                                                className="flex size-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#667292]/40"
                                            >
                                                {open ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                                            </button>
                                        </TableCell>

                                        <TableCell>
                                            <button type="button" onClick={() => onToggle(item.id)} className="flex min-w-0 items-center gap-3 text-left">
                                                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-semibold text-slate-600">
                                                    {initials(item.item_name)}
                                                </span>
                                                <span className="min-w-0">
                                                    <span className="block truncate font-medium text-slate-900">{item.item_name}</span>
                                                    <span className="block truncate text-xs text-slate-500 lg:hidden">
                                                        {item.category?.category_name ?? 'Uncategorized'}
                                                    </span>
                                                </span>
                                            </button>
                                        </TableCell>

                                        <TableCell className="hidden lg:table-cell">
                                            <Pill>{item.category?.category_name ?? 'Uncategorized'}</Pill>
                                        </TableCell>

                                        <TableCell className="hidden lg:table-cell">
                                            <div className="flex flex-wrap gap-1.5">
                                                {chips.length === 0 && <span className="text-slate-400">—</span>}
                                                {shown.map((c) => (
                                                    <Pill key={c.id} tone={c.status === 'ok' ? 'slate' : TONE[c.status]} className="gap-1">
                                                        <b className="font-semibold">{c.label}</b>
                                                        <span className="tabular-nums">{c.stock}</span>
                                                    </Pill>
                                                ))}
                                                {chips.length > shown.length && (
                                                    <span className="px-1 text-xs text-slate-500">+{chips.length - shown.length} more</span>
                                                )}
                                            </div>
                                        </TableCell>

                                        <TableCell className="text-right">
                                            <Pill tone={TONE[totalStatus]} title={STATUS_LABEL[totalStatus]} className="font-semibold tabular-nums">
                                                {total}
                                            </Pill>
                                        </TableCell>

                                        {showActions && (
                                            <TableCell>
                                                <div className="flex justify-end">
                                                    <ActionMenu items={buildActions(item)} />
                                                </div>
                                            </TableCell>
                                        )}
                                    </TableRow>

                                    {/* Expanded panel: the sizes of this item */}
                                    {open && (
                                        <TableRow className="bg-slate-50 hover:bg-slate-50">
                                            <TableCell colSpan={colSpan} className="px-4 pb-4 pt-0">
                                                <ItemVariantTable item={item} variants={variants} total={total} canEdit={canEdit} />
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