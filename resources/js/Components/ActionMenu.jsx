import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from '@inertiajs/react';
import { ChevronDown, MoreHorizontal } from 'lucide-react';
import { Button } from '@/Components/ui/Button';

const MENU_WIDTH = 208; // w-52
const GAP = 4;
const EDGE = 8;

/**
 * Dropdown menu for row / card actions.
 *
 * items: [{ key, label, icon: LucideIcon, onClick?, href?, external?, danger?, separatorBefore? }]
 *   - href  -> Inertia <Link> (or a plain <a target="_blank"> when external: true, e.g. print pages)
 *   - onClick -> button
 * mobile = true: a full-width "Actions" button with bigger (44px) menu rows.
 *
 * The menu is rendered in a portal with fixed positioning, so it is never clipped by the
 * table's overflow-x-auto wrapper. It flips upward near the bottom of the screen.
 */
export default function ActionMenu({ items = [], mobile = false, label = 'Actions' }) {
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState(null);
    const btnRef = useRef(null);
    const menuRef = useRef(null);

    const close = (returnFocus = false) => {
        setOpen(false);
        setPos(null);
        if (returnFocus) btnRef.current?.focus();
    };

    // Place the menu under the trigger (right-aligned), or above it when there is no room below.
    useLayoutEffect(() => {
        if (!open || !btnRef.current || !menuRef.current) return;
        const r = btnRef.current.getBoundingClientRect();
        const w = mobile ? Math.max(r.width, MENU_WIDTH) : MENU_WIDTH;
        const h = menuRef.current.offsetHeight;

        let top = r.bottom + GAP;
        if (top + h > window.innerHeight - EDGE) top = Math.max(EDGE, r.top - h - GAP);

        let left = r.right - w;
        left = Math.min(Math.max(EDGE, left), window.innerWidth - w - EDGE);

        setPos({ top, left, width: w });
    }, [open, mobile, items.length]);

    // Close on outside click, Escape, resize or page scroll. Focus the first item on open.
    useEffect(() => {
        if (!open) return undefined;

        const onPointerDown = (e) => {
            if (menuRef.current?.contains(e.target) || btnRef.current?.contains(e.target)) return;
            close();
        };
        const onKey = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                close(true);
                return;
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                const nodes = [...(menuRef.current?.querySelectorAll('[role="menuitem"]') ?? [])];
                if (nodes.length === 0) return;
                const i = nodes.indexOf(document.activeElement);
                const next = e.key === 'ArrowDown' ? (i + 1) % nodes.length : (i - 1 + nodes.length) % nodes.length;
                nodes[next].focus();
            }
        };
        const onScroll = (e) => {
            if (menuRef.current?.contains(e.target)) return;
            close();
        };

        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('keydown', onKey);
        window.addEventListener('resize', close);
        window.addEventListener('scroll', onScroll, true);

        const focusTimer = setTimeout(() => menuRef.current?.querySelector('[role="menuitem"]')?.focus(), 0);

        return () => {
            clearTimeout(focusTimer);
            document.removeEventListener('pointerdown', onPointerDown);
            document.removeEventListener('keydown', onKey);
            window.removeEventListener('resize', close);
            window.removeEventListener('scroll', onScroll, true);
        };
    }, [open]);

    if (items.length === 0) return null;

    const rowClass = (danger) =>
        [
            'flex w-full items-center gap-2.5 px-3 text-left text-sm focus:outline-none',
            mobile ? 'min-h-11' : 'py-2',
            danger
                ? 'text-red-600 hover:bg-red-50 focus:bg-red-50'
                : 'text-slate-700 hover:bg-slate-50 focus:bg-slate-50',
        ].join(' ');

    return (
        <>
            {mobile ? (
                <Button
                    ref={btnRef}
                    type="button"
                    variant="outline"
                    className="min-h-11 w-full justify-center gap-2"
                    aria-haspopup="menu"
                    aria-expanded={open}
                    onClick={() => (open ? close() : setOpen(true))}
                >
                    <MoreHorizontal className="h-4 w-4" />
                    <span className="text-sm">{label}</span>
                    <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
                </Button>
            ) : (
                <Button
                    ref={btnRef}
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={label}
                    title={label}
                    aria-haspopup="menu"
                    aria-expanded={open}
                    onClick={() => (open ? close() : setOpen(true))}
                >
                    <MoreHorizontal className="h-4 w-4" />
                </Button>
            )}

            {open &&
                createPortal(
                    <div
                        ref={menuRef}
                        role="menu"
                        aria-label={label}
                        style={{
                            position: 'fixed',
                            top: pos?.top ?? 0,
                            left: pos?.left ?? 0,
                            width: pos?.width ?? MENU_WIDTH,
                            visibility: pos ? 'visible' : 'hidden',
                        }}
                        className="z-[100] overflow-hidden rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
                    >
                        {items.map(({ key, label: text, icon: Icon, onClick, href, external, danger, separatorBefore }) => (
                            <div key={key}>
                                {separatorBefore && <div className="my-1 border-t border-slate-100" />}
                                {href && external ? (
                                    <a
                                        href={href}
                                        target="_blank"
                                        rel="noreferrer"
                                        role="menuitem"
                                        className={rowClass(danger)}
                                        onClick={() => close()}
                                    >
                                        {Icon && <Icon className="h-4 w-4 shrink-0" />}
                                        {text}
                                    </a>
                                ) : href ? (
                                    <Link href={href} role="menuitem" className={rowClass(danger)} onClick={() => close()}>
                                        {Icon && <Icon className="h-4 w-4 shrink-0" />}
                                        {text}
                                    </Link>
                                ) : (
                                    <button
                                        type="button"
                                        role="menuitem"
                                        className={rowClass(danger)}
                                        onClick={() => {
                                            close();
                                            onClick?.();
                                        }}
                                    >
                                        {Icon && <Icon className="h-4 w-4 shrink-0" />}
                                        {text}
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>,
                    document.body,
                )}
        </>
    );
}