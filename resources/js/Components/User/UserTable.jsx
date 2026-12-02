import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/Components/ui/table';
import ActionMenu from '@/Components/ActionMenu';
import { EmptyState } from '@/Components/Index';
import { cx } from '@/Components/ui/kit';
import { KeyRound, Mail, Pencil, ShieldCheck, Trash2 } from 'lucide-react';

const ADMIN_ROLE = 'super_admin';

// Same role always gets the same color.
const BADGES = [
    'bg-sky-50 text-sky-700 ring-sky-200',
    'bg-violet-50 text-violet-700 ring-violet-200',
    'bg-emerald-50 text-emerald-700 ring-emerald-200',
    'bg-rose-50 text-rose-700 ring-rose-200',
    'bg-teal-50 text-teal-700 ring-teal-200',
    'bg-orange-50 text-orange-700 ring-orange-200',
];
const AVATARS = ['bg-[#667292]', 'bg-sky-600', 'bg-violet-600', 'bg-emerald-600', 'bg-rose-500', 'bg-teal-600', 'bg-orange-500'];

const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const badgeFor = (role) => (role === ADMIN_ROLE ? 'bg-[#3a4157] text-white ring-[#3a4157]' : BADGES[hash(role) % BADGES.length]);
const avatarFor = (name) => AVATARS[hash(name) % AVATARS.length];

function RoleBadge({ role }) {
    if (!role) {
        return (
            <span className="inline-flex rounded-full bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-400 ring-1 ring-inset ring-slate-200">
                No role
            </span>
        );
    }
    return (
        <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ring-1 ring-inset', badgeFor(role))}>
            {role === ADMIN_ROLE && <ShieldCheck className="h-3 w-3" />}
            {role}
        </span>
    );
}

function Avatar({ name, className }) {
    return (
        <span
            className={cx(
                'flex shrink-0 items-center justify-center rounded-full font-semibold text-white',
                avatarFor(name),
                className,
            )}
        >
            {name?.charAt(0)?.toUpperCase() ?? '?'}
        </span>
    );
}

function YouBadge() {
    return <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">You</span>;
}

export default function UserTable({
    rows,
    currentId,
    canEditUser,
    onEdit,
    onDelete,
    onResetPassword,
    onSendCredentials,
    emptyTitle,
    emptyHint,
}) {
    /**
     * Menu items for one user (shown in a dropdown on both layouts).
     * Users the viewer can't edit have no actions ("Admin only" is shown instead).
     * You can't send credentials to, reset the password of, or delete yourself.
     * Delete is red, with a divider above it.
     */
    const buildActions = (u) => {
        if (!canEditUser(u)) return [];

        const isSelf = u.id === currentId;
        const items = [{ key: 'edit', label: 'Edit', icon: Pencil, onClick: () => onEdit(u) }];

        if (onSendCredentials && !isSelf) {
            items.push({ key: 'credentials', label: 'Send credentials', icon: Mail, onClick: () => onSendCredentials(u) });
        }
        if (onResetPassword && !isSelf) {
            items.push({ key: 'reset', label: 'Reset & email password', icon: KeyRound, onClick: () => onResetPassword(u) });
        }
        if (!isSelf) {
            items.push({ key: 'delete', label: 'Delete', icon: Trash2, danger: true, separatorBefore: true, onClick: () => onDelete(u) });
        }

        return items;
    };

    return (
        <>
            {/* ---------- Phones & small tablets: one card per user ---------- */}
            <div className="md:hidden">
                {rows.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-white py-6">
                        <EmptyState title={emptyTitle} hint={emptyHint} />
                    </div>
                ) : (
                    <ul className="space-y-3">
                        {rows.map((u) => {
                            const isSelf = u.id === currentId;
                            const editable = canEditUser(u);

                            return (
                                <li key={u.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                                    <div className="flex items-start gap-3">
                                        <Avatar name={u.name} className="size-10 text-sm" />
                                        <div className="min-w-0 flex-1">
                                            <p className="break-words font-semibold text-slate-900">
                                                {u.name}
                                                {isSelf && <YouBadge />}
                                            </p>
                                            <p className="mt-0.5 break-all text-sm text-slate-500">{u.email}</p>
                                        </div>
                                    </div>

                                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                                        <RoleBadge role={u.role} />
                                        <span className="text-xs text-slate-500">Joined {u.created_at}</span>
                                    </div>

                                    <div className="mt-3 border-t border-slate-100 pt-3">
                                        {editable ? (
                                            <ActionMenu items={buildActions(u)} mobile />
                                        ) : (
                                            <p className="text-xs text-slate-400">Admin only</p>
                                        )}
                                    </div>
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
                            <TableHead>Name</TableHead>
                            <TableHead>Email</TableHead>
                            <TableHead>Role</TableHead>
                            <TableHead>Joined</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rows.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={5}>
                                    <EmptyState title={emptyTitle} hint={emptyHint} />
                                </TableCell>
                            </TableRow>
                        ) : (
                            rows.map((u) => (
                                <TableRow key={u.id}>
                                    <TableCell>
                                        <div className="flex items-center gap-3">
                                            <Avatar name={u.name} className="size-8 text-xs" />
                                            <p className="truncate font-medium text-slate-900">
                                                {u.name}
                                                {u.id === currentId && <YouBadge />}
                                            </p>
                                        </div>
                                    </TableCell>
                                    <TableCell>{u.email}</TableCell>
                                    <TableCell>
                                        <RoleBadge role={u.role} />
                                    </TableCell>
                                    <TableCell>{u.created_at}</TableCell>
                                    <TableCell>
                                        <div className="flex justify-end">
                                            {canEditUser(u) ? (
                                                <ActionMenu items={buildActions(u)} />
                                            ) : (
                                                <span className="text-xs text-slate-400">Admin only</span>
                                            )}
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </div>
        </>
    );
}