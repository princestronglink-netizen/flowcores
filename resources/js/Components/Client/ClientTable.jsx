import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/Components/ui/table';
import ActionMenu from '@/Components/ActionMenu';
import { EmptyState } from '@/Components/Index';
import ContactList from '@/Components/Client/ContactList';
import { Pencil, Trash2 } from 'lucide-react';

export default function ClientTable({ rows, canEdit, canDelete, onEdit, onDelete, emptyTitle, emptyHint }) {
    const showActions = canEdit || canDelete;
    const colSpan = 3 + (showActions ? 1 : 0);

    /** Menu items for one client (shown in a dropdown on both layouts). Delete is red, with a divider above it. */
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
            {/* ---------- Phones & small tablets: one card per client ---------- */}
            <div className="md:hidden">
                {rows.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white py-6">
                        <EmptyState title={emptyTitle} hint={emptyHint} />
                    </div>
                ) : (
                    <ul className="space-y-3">
                        {rows.map((c) => (
                            <li key={c.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                                <p className="break-words font-semibold text-slate-900">{c.client_name}</p>

                                {c.address && (
                                    <p className="mt-1 whitespace-pre-line break-words text-sm text-slate-600">{c.address}</p>
                                )}

                                <div className="mt-3 border-t border-slate-100 pt-3">
                                    <p className="mb-1.5 text-xs font-medium text-slate-500">Contact people</p>
                                    {/* showAll: on a card there is room, so list every contact */}
                                    <ContactList contacts={c.contact_people} showAll />
                                </div>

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

            {/* ---------- md and up: the regular table ---------- */}
            <div className="hidden overflow-x-auto md:block">
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Client</TableHead>
                            <TableHead>Address</TableHead>
                            <TableHead>Contact people</TableHead>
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
                                        <p className="font-medium text-slate-900">{c.client_name}</p>
                                    </TableCell>
                                    <TableCell className="whitespace-pre-line">{c.address || '—'}</TableCell>
                                    <TableCell>
                                        <ContactList contacts={c.contact_people} />
                                    </TableCell>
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