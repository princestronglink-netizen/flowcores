import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { router } from '@inertiajs/react';
import { ArrowRightLeft, Bell, ClipboardCheck, FilePlus2, Package, Truck } from 'lucide-react';
import { cx } from '@/Components/ui/kit';

const POLL_MS = 30000;

export const ICONS = {
    client_po: { Icon: ClipboardCheck, wrap: 'bg-emerald-100 text-emerald-700' },
    delivery: { Icon: Truck, wrap: 'bg-sky-100 text-sky-700' },
    transaction: { Icon: FilePlus2, wrap: 'bg-violet-100 text-violet-700' },
    stage: { Icon: ArrowRightLeft, wrap: 'bg-amber-100 text-amber-700' },
    stock: { Icon: Package, wrap: 'bg-orange-100 text-orange-700' },
};

export  const timeAgo = (value) => {
    const minutes = Math.floor((Date.now() - new Date(value).getTime()) / 60000);
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
    return new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' });
};

export default function NotificationBell() {
    const rootRef = useRef(null);
    const [open, setOpen] = useState(false);
    const [items, setItems] = useState([]);
    const [unread, setUnread] = useState(0);
    const [loaded, setLoaded] = useState(false);
    const [failed, setFailed] = useState(false);

    const load = useCallback(async () => {
        try {
            const { data } = await axios.get(route('notifications.index'));
            setItems(data.items);
            setUnread(data.unread);
            setFailed(false);
            setLoaded(true);
        } catch {
            setFailed(true);
        }
    }, []);

    // Load now, every 30s while the tab is visible, and right after any Inertia action.
    useEffect(() => {
        load();

        const tick = () => document.visibilityState === 'visible' && load();
        const timer = setInterval(tick, POLL_MS);
        document.addEventListener('visibilitychange', tick);
        const offSuccess = router.on('success', () => load());

        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', tick);
            offSuccess();
        };
    }, [load]);

    // Close on outside click or Esc.
    useEffect(() => {
        if (!open) return;

        const onDown = (e) => !rootRef.current?.contains(e.target) && setOpen(false);
        const onKey = (e) => e.key === 'Escape' && setOpen(false);
        document.addEventListener('pointerdown', onDown);
        document.addEventListener('keydown', onKey);

        return () => {
            document.removeEventListener('pointerdown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    const toggle = () => {
        if (!open) load();
        setOpen((v) => !v);
    };

    const openItem = async (n) => {
        setOpen(false);

        if (!n.read) {
            setItems((list) => list.map((i) => (i.id === n.id ? { ...i, read: true } : i)));
            setUnread((c) => Math.max(0, c - 1));
            try {
                await axios.post(route('notifications.read', n.id));
            } catch {
                // The next refresh shows the real state.
            }
        }

        if (n.url) router.visit(n.url);
    };

    const readAll = async () => {
        try {
            await axios.post(route('notifications.readAll'));
        } finally {
            load();
        }
    };

    return (
        <div ref={rootRef} className="relative">
            <button
                type="button"
                onClick={toggle}
                aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
                aria-expanded={open}
                className="relative flex size-11 items-center justify-center rounded-full text-[#667292] transition hover:bg-[#eef1f5] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8d9db6] sm:size-10"
            >
                <Bell className="size-5" />
                {unread > 0 && (
                    <span className="absolute right-0.5 top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold tabular-nums text-white ring-2 ring-white">
                        {unread > 99 ? '99+' : unread}
                    </span>
                )}
            </button>

            {open && (
                // Phones: spans the screen under the header. sm+: dropdown under the bell.
                <div className="fixed inset-x-2 top-16 z-50 overflow-hidden rounded-xl border border-[#bccad6] bg-white text-left shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96">
                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
                        <h2 className="text-sm font-semibold text-[#3a4157]">Notifications</h2>
                        {unread > 0 && (
                            <button type="button" onClick={readAll} className="text-xs font-medium text-[#667292] hover:underline">
                                Mark all as read
                            </button>
                        )}
                    </div>

                    {failed && <p className="bg-amber-50 px-4 py-2 text-xs text-amber-800">Couldn't refresh notifications.</p>}

                    {items.length === 0 ? (
                        <p className="px-4 py-10 text-center text-sm text-slate-500">
                            {loaded ? 'No notifications yet.' : failed ? 'Try again in a moment.' : 'Loading…'}
                        </p>
                    ) : (
                        <ul className="max-h-[70dvh] divide-y divide-slate-100 overflow-y-auto overscroll-contain sm:max-h-96">
                            {items.map((n) => {
                                const { Icon, wrap } = ICONS[n.kind] ?? { Icon: Bell, wrap: 'bg-slate-100 text-slate-600' };

                                return (
                                    <li key={n.id}>
                                        <button
                                            type="button"
                                            onClick={() => openItem(n)}
                                            className={cx(
                                                'flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50',
                                                !n.read && 'bg-[#eef3fa]',
                                            )}
                                        >
                                            <span className={cx('flex size-9 shrink-0 items-center justify-center rounded-full', wrap)}>
                                                <Icon className="size-4" />
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className={cx('block break-words text-sm text-slate-900', !n.read && 'font-semibold')}>
                                                    {n.title}
                                                </span>
                                                <span className="mt-0.5 block break-words text-xs text-slate-600">{n.message}</span>
                                                <span className="mt-1 block text-[11px] text-slate-400">{timeAgo(n.created_at)}</span>
                                            </span>
                                            {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-sky-600" aria-label="Unread" />}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            )}
        </div>
    );
}