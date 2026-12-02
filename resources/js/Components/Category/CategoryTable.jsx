import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/Components/ui/table';
import ActionMenu from '@/Components/ActionMenu';
import { EmptyState, Pill } from '@/Components/Index';
import { Pencil, Trash2 } from 'lucide-react';

export default function CategoryTable({ rows, canEdit, canDelete, onEdit, onDelete, emptyTitle, emptyHint }) {
    const showActions = canEdit || canDelete;
    const colSpan = 3 + (showActions ? 1 : 0);

    /** Menu items for one category (shown in a dropdown on both layouts). Delete is red, with a divider above it. */
    const buildActions = (c) => {
        const items = [];

        if (canEdit) {
            items.push({ key: 'edit', label: 'Edit', icon: Pencil, onClick: () => onEdit(c) });
        }
        if (canDelete) {
            items.push({
                key: 'delete',
                label: 'Delete',
                icon: Trash2,
                danger: true,
                separatorBefore: items.length > 0,
                onClick: () => onDelete(c),
            });
        }

        return items;
    };

    return (
        <>
            {/* ---------- Phones & small tablets: one card per category ---------- */}
            <div className="md:hidden">
                {rows.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white py-6">
                        <EmptyState title={emptyTitle} hint={emptyHint} />
                    </div>
                ) : (
                    <ul className="space-y-3">
                        {rows.map((c) => (
                            <li key={c.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                                <div className="flex items-start justify-between gap-3">
                                    <p className="min-w-0 break-words font-semibold text-slate-900">{c.category_name}</p>
                                    <Pill className="shrink-0 tabular-nums">
                                        {c.items_count} {c.items_count === 1 ? 'item' : 'items'}
                                    </Pill>
                                </div>

                                <p className="mt-1 break-words text-sm text-slate-500">{c.description || 'No description'}</p>

                                {showActions && (
                                    <div className="mt-3 border-t border-slate-100 pt-3">
                                        <ActionMenu items={buildActions(c)} mobile />
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {/* ---------- md and up: the table ---------- */}
            <div className="hidden overflow-x-auto md:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Category</TableHead>
                            <TableHead>Description</TableHead>
                            <TableHead className="text-right">Items</TableHead>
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
                            rows.map((c) => (
                                <TableRow key={c.id}>
                                    <TableCell>
                                        <p className="font-medium text-slate-900">{c.category_name}</p>
                                    </TableCell>
                                    <TableCell>{c.description || '—'}</TableCell>
                                    <TableCell className="text-right tabular-nums">{c.items_count}</TableCell>
                                    {showActions && (
                                        <TableCell>
                                            <div className="flex justify-end">
                                                <ActionMenu items={buildActions(c)} />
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