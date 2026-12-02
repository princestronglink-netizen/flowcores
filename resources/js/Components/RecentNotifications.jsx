import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { router } from '@inertiajs/react';
import { Bell, BellRing } from 'lucide-react';
import { cx } from '@/Components/ui/kit';
import { ICONS, timeAgo } from '@/Components/NotificationBell';

const POLL_MS = 30000;
const SHOW = 6;

/** Dashboard panel: latest notifications, unread ones marked "New". */
export default function RecentNotifications() {
    const [items, setItems] = useState([]);
    const [unread, setUnread] = useState(0);
    const [loaded, setLoaded] = useState(false);

    const load = useCallback(async () => {
        try {
            const { data } = await axios.get(route('notifications.index'));
            setItems(data.items.slice(0, SHOW));
            setUnread(data.unread);
        } catch {
            // keep what is already shown
        } finally {
            setLoaded(true);
        }
    }, []);

    useEffect(() => {
        load();

        const tick = () => document.visibilityState === 'visible' && load();
        const timer = setInterval(tick, POLL_MS);
        document.addEventListener('visibilitychange', tick);

        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', tick);
        };
    }, [load]);

    const openItem = async (n) => {
        if (!n.read) {
            setItems((list) => list.map((i) => (i.id === n.id ? { ...i, read: true } : i)));
            setUnread((c) => Math.max(0, c - 1));
            try {
                await axios.post(route('notifications.read', n.id));
            } catch {
                // next refresh shows the real state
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
        <section className="flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <header className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5 sm:px-5 sm:py-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                    <BellRing className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                    <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        What's new
                        {unread > 0 && (
                            <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-sky-700">
                                {unread} new
                            </span>
                        )}
                    </h3>
                    <p className="truncate text-xs text-slate-500">Latest updates across the system</p>
                </div>
                {unread > 0 && (
                    <button
                        type="button"
                        onClick={readAll}
                        className="inline-flex min-h-11 shrink-0 items-center px-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 sm:min-h-0 sm:px-0"
                    >
                        Mark all as read
                    </button>
                )}
            </header>

            {items.length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-slate-500">
                    {loaded ? 'No notifications yet.' : 'Loading…'}
                </p>
            ) : (
                <ul className="max-h-[60vh] divide-y divide-slate-100 overflow-y-auto overscroll-contain sm:max-h-[420px]">
                    {items.map((n) => {
                        const { Icon, wrap } = ICONS[n.kind] ?? { Icon: Bell, wrap: 'bg-slate-100 text-slate-600' };

                        return (
                            <li key={n.id}>
                                <button
                                    type="button"
                                    onClick={() => openItem(n)}
                                    className={cx(
                                        'flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 sm:px-5',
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
                                    {!n.read && (
                                        <span className="mt-0.5 shrink-0 rounded-full bg-sky-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                                            New
                                        </span>
                                    )}
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}