// resources/js/Pages/Report/Charts.jsx
// Tiles and graphs in plain HTML: no chart library needed. The report table below is the table view.
import { useState } from 'react';
import {
    AlertTriangle, ArrowDownToLine, ArrowUpFromLine, Boxes, Package, ShoppingCart, Tag, TrendingDown, TrendingUp, Wallet,
} from 'lucide-react';
import { formatCell } from './format';

const COLORS = ['#2a78d6', '#eb6834'];
const NEGATIVE = '#e34948';
const STATUS_COLORS = { 'Out of stock': '#e34948', 'Low stock': '#f0a21a', 'In stock': '#2f9e6e' };

const compact = new Intl.NumberFormat('en-PH', { notation: 'compact', maximumFractionDigits: 1 });
const show = (value, chart) => formatCell(value, { num: true, money: chart.money }) + (chart.suffix ?? '');
const axis = (value, chart) => (chart.money ? '₱' : '') + compact.format(value);

/** Round the axis maximum up to 1, 2, 5 or 10 times a power of ten. */
function niceMax(value) {
    if (value <= 0) return 1;
    const power = 10 ** Math.floor(Math.log10(value));
    return [1, 2, 5, 10].find((step) => step * power >= value) * power;
}

/* ------------------------------- Tiles ------------------------------- */

// Picks an icon and a colour from the tile's label, so each number is easy to spot.
function tileLook(label) {
    const l = label.toLowerCase();
    if (/out of stock|restock|low stock|loss/.test(l)) return { Icon: AlertTriangle, tone: 'bg-red-50 text-red-600', bar: 'border-l-red-400' };
    if (/profit|sales/.test(l)) return { Icon: TrendingUp, tone: 'bg-emerald-50 text-emerald-600', bar: 'border-l-emerald-400' };
    if (/purchase|cost/.test(l)) return { Icon: ShoppingCart, tone: 'bg-orange-50 text-orange-600', bar: 'border-l-orange-400' };
    if (/value|price/.test(l)) return { Icon: l.includes('decrease') ? TrendingDown : Wallet, tone: 'bg-violet-50 text-violet-600', bar: 'border-l-violet-400' };
    if (/units in\b|received/.test(l) && !/stock/.test(l)) return { Icon: ArrowDownToLine, tone: 'bg-blue-50 text-blue-600', bar: 'border-l-blue-400' };
    if (/units out|deliver/.test(l)) return { Icon: ArrowUpFromLine, tone: 'bg-amber-50 text-amber-600', bar: 'border-l-amber-400' };
    if (/increase|decrease|first-time/.test(l)) return { Icon: Tag, tone: 'bg-violet-50 text-violet-600', bar: 'border-l-violet-400' };
    if (/sizes|items/.test(l)) return { Icon: Boxes, tone: 'bg-slate-100 text-slate-600', bar: 'border-l-slate-400' };
    return { Icon: Package, tone: 'bg-blue-50 text-blue-600', bar: 'border-l-blue-400' };
}

function Tile({ tile }) {
    const { Icon, tone, bar } = tileLook(tile.label);

    return (
        <div className={`flex gap-3 rounded-xl border border-l-4 border-slate-200 bg-white p-3.5 ${bar}`}>
            <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${tone}`}>
                <Icon className="size-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
                <dt className="text-xs text-slate-500">{tile.label}</dt>
                <dd className="mt-0.5 break-words text-xl font-semibold tabular-nums text-slate-900">
                    {formatCell(tile.value, { num: true, money: tile.money })}
                </dd>
                {tile.note && (
                    <p className="mt-1 flex items-start gap-1 text-[11px] leading-snug text-amber-700">
                        <AlertTriangle className="mt-px size-3 shrink-0" aria-hidden="true" />
                        {tile.note}
                    </p>
                )}
            </div>
        </div>
    );
}

/* ------------------------------- Cards ------------------------------- */

function Card({ title, hint, wide, children }) {
    return (
        <figure className={`min-w-0 break-inside-avoid rounded-xl border border-slate-200 bg-white p-4 ${wide ? 'lg:col-span-2' : ''}`}>
            <figcaption className="mb-3">
                <span className="block text-sm font-semibold text-slate-900">{title}</span>
                {hint && <span className="mt-0.5 block text-xs text-slate-500">{hint}</span>}
            </figcaption>
            {children}
        </figure>
    );
}

const Empty = () => (
    <div className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
        No data for this selection. Try a longer date range.
    </div>
);

/* ------------------------------ Columns ------------------------------ */

function Columns({ chart }) {
    const [active, setActive] = useState(null);
    const values = chart.data.flatMap((d) => chart.series.map((s) => Number(d[s.key]) || 0));
    const hasData = values.some((v) => v !== 0);
    const max = niceMax(Math.max(0, ...values));
    const labelEvery = Math.ceil(chart.data.length / 8);
    const row = active === null ? null : chart.data[active];
    const totals = chart.series.map((s) => chart.data.reduce((sum, d) => sum + (Number(d[s.key]) || 0), 0));

    return (
        <Card title={chart.title} hint="Hover or tap a column to see its exact numbers." wide>
            {hasData && (
                <div className="mb-3 flex flex-wrap gap-2">
                    {chart.series.map((s, i) => (
                        <span key={s.key} className="inline-flex items-center gap-2 rounded-full bg-slate-50 px-3 py-1 text-xs text-slate-700">
                            <span className="size-2.5 rounded-full" style={{ background: COLORS[i] }} />
                            {s.label}
                            <strong className="font-semibold tabular-nums text-slate-900">{show(totals[i], chart)}</strong>
                        </span>
                    ))}
                    {chart.series.length > 0 && <span className="self-center text-[11px] text-slate-400">total for the period</span>}
                </div>
            )}

            {!hasData ? (
                <Empty />
            ) : (
                <>
                    <p
                        className="mb-2 flex min-h-8 items-center rounded-lg bg-slate-50 px-3 text-xs text-slate-700 print:hidden"
                        aria-live="polite"
                    >
                        {row ? (
                            <span>
                                <strong className="text-slate-900">{row.label}</strong>
                                {chart.series.map((s) => ` · ${s.label}: ${show(row[s.key], chart)}`).join('')}
                            </span>
                        ) : (
                            <span className="text-slate-400">Pick a column to see its values here.</span>
                        )}
                    </p>

                    <div className="flex gap-2">
                        <div className="flex h-44 w-10 flex-col justify-between text-right text-[10px] tabular-nums text-slate-500">
                            <span>{axis(max, chart)}</span>
                            <span>{axis(max / 2, chart)}</span>
                            <span>0</span>
                        </div>
                        <div className="relative min-w-0 flex-1 overflow-x-auto">
                            {/* gridlines */}
                            <div className="pointer-events-none absolute inset-x-0 top-0 h-44">
                                <div className="absolute inset-x-0 top-0 border-t border-dashed border-slate-200" />
                                <div className="absolute inset-x-0 top-1/2 border-t border-dashed border-slate-200" />
                            </div>
                            <div className="relative flex min-w-full">
                                {chart.data.map((d, i) => (
                                    <button
                                        key={i}
                                        type="button"
                                        onMouseEnter={() => setActive(i)}
                                        onMouseLeave={() => setActive(null)}
                                        onFocus={() => setActive(i)}
                                        onClick={() => setActive(i)}
                                        aria-label={`${d.label}: ${chart.series.map((s) => `${s.label} ${show(d[s.key], chart)}`).join(', ')}`}
                                        className={`min-w-4 flex-1 rounded-t outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${active === i ? 'bg-blue-50' : ''}`}
                                    >
                                        <span className="flex h-44 items-end justify-center gap-0.5 border-b border-slate-300 px-0.5">
                                            {chart.series.map((s, j) => (
                                                <span
                                                    key={s.key}
                                                    className="w-full max-w-5 rounded-t"
                                                    style={{
                                                        height: `${(Math.max(0, d[s.key]) / max) * 100}%`,
                                                        background: COLORS[j],
                                                    }}
                                                />
                                            ))}
                                        </span>
                                        <span className="block h-5 whitespace-nowrap pt-1 text-[10px] text-slate-500">
                                            {i % labelEvery === 0 ? d.label : ''}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    {values.some((v) => v < 0) && (
                        <p className="mt-1 text-xs text-slate-500">
                            Periods with more returns than deliveries are negative and are not drawn: see the table.
                        </p>
                    )}
                </>
            )}
        </Card>
    );
}

/* -------------------------------- Bars -------------------------------- */

function Bars({ chart, wide = false }) {
    const max = Math.max(0, ...chart.data.map((d) => Math.abs(d.value)));
    const total = chart.data.reduce((sum, d) => sum + Math.abs(d.value), 0);
    const byStatus = chart.data.some((d) => STATUS_COLORS[d.label]);
    const ranked = !byStatus && chart.data.length > 3;

    return (
        <Card title={chart.title} wide={wide} hint={ranked ? 'Biggest first. The % is each one’s share of the list shown.' : undefined}>
            {max === 0 ? (
                <Empty />
            ) : (
                <ul className={wide ? 'grid gap-x-10 gap-y-2.5 sm:grid-cols-2' : 'space-y-2.5'}>
                    {chart.data.map((d, i) => (
                        <li key={i} title={`${d.label}: ${show(d.value, chart)}`}>
                            <div className="flex items-baseline justify-between gap-3 text-xs">
                                <span className="flex min-w-0 items-baseline gap-2">
                                    {ranked && <span className="w-4 shrink-0 text-right tabular-nums text-slate-400">{i + 1}</span>}
                                    <span className="truncate text-slate-700">{d.label}</span>
                                </span>
                                <span className="shrink-0 tabular-nums text-slate-900">
                                    <strong className="font-semibold">{show(d.value, chart)}</strong>
                                    {ranked && total > 0 && (
                                        <span className="ml-2 text-slate-400">{Math.round((Math.abs(d.value) / total) * 100)}%</span>
                                    )}
                                </span>
                            </div>
                            <div className="mt-1 h-2 rounded-full bg-slate-100">
                                <div
                                    className="h-full rounded-full"
                                    style={{
                                        width: `${(Math.abs(d.value) / max) * 100}%`,
                                        background: STATUS_COLORS[d.label] ?? (d.value < 0 ? NEGATIVE : COLORS[0]),
                                    }}
                                />
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </Card>
    );
}

/* ------------------------------- Trends ------------------------------- */

/**
 * One small graph per item, all on the same scale so items can be compared.
 * Uses only the data that exists: months where nothing happened (at the start or the end) are dropped,
 * items with no activity are hidden, and a long list starts with the first few.
 */
const TREND_LIMIT = 6;

function Trends({ chart }) {
    const [all, setAll] = useState(false);

    const items = chart.data.filter((d) => d.points.some((p) => p.value !== 0));
    const count = items[0]?.points.length ?? 0;
    const used = (i) => items.some((d) => d.points[i].value !== 0);

    let first = 0;
    let last = count - 1;
    while (first < last && !used(first)) first++;
    while (last > first && !used(last)) last--;

    const shown = items.map((d) => ({ ...d, points: d.points.slice(first, last + 1) }));
    const max = Math.max(0, ...shown.flatMap((d) => d.points.map((p) => p.value))) || 1;
    const visible = all ? shown : shown.slice(0, TREND_LIMIT);
    const range = shown[0] ? `${shown[0].points[0].label} to ${shown[0].points[shown[0].points.length - 1].label}` : '';

    return (
        <Card
            title={chart.title}
            hint={shown.length ? `${shown.length} ${shown.length === 1 ? 'item' : 'items'} with activity, ${range}. Every mini graph uses the same scale, so taller means more.` : undefined}
            wide
        >
            {shown.length === 0 ? (
                <Empty />
            ) : (
                <>
                    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {visible.map((item, i) => {
                            const pts = item.points;
                            const latest = pts[pts.length - 1].value;
                            const before = pts.length > 1 ? pts[pts.length - 2].value : null;
                            const diff = before === null ? null : latest - before;
                            const total = pts.reduce((sum, p) => sum + p.value, 0);

                            return (
                                <li key={i} className="min-w-0 break-inside-avoid rounded-lg border border-slate-100 bg-slate-50/60 p-3">
                                    <p className="truncate text-xs font-medium text-slate-900" title={item.label}>{item.label}</p>
                                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                                        <span>In stock now: <strong className="text-slate-700">{formatCell(item.current, { num: true })}</strong></span>
                                        <span>Total: <strong className="text-slate-700">{show(total, chart)}</strong></span>
                                        {diff !== null && diff !== 0 && (
                                            <span className={`inline-flex items-center gap-0.5 ${diff > 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                                                {diff > 0 ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
                                                {diff > 0 ? 'up' : 'down'} from {pts[pts.length - 2].label}
                                            </span>
                                        )}
                                    </p>
                                    <div className="mt-2 flex h-16 items-end gap-1 border-b border-slate-300">
                                        {pts.map((p) => (
                                            <span
                                                key={p.label}
                                                title={`${p.label}: ${show(p.value, chart)}`}
                                                className="flex h-full flex-1 items-end justify-center"
                                            >
                                                <span
                                                    className="w-full max-w-8 rounded-t"
                                                    style={{ height: `${(Math.max(0, p.value) / max) * 100}%`, minHeight: p.value > 0 ? 2 : 0, background: COLORS[0] }}
                                                />
                                            </span>
                                        ))}
                                    </div>
                                    <div className="mt-1 flex justify-between text-[10px] text-slate-500">
                                        <span>{pts[0].label}</span>
                                        {pts.length > 1 && <span>{pts[pts.length - 1].label}</span>}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>

                    {shown.length > TREND_LIMIT && (
                        <button
                            type="button"
                            onClick={() => setAll((v) => !v)}
                            className="mt-3 w-full rounded-lg border border-slate-200 bg-white py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 print:hidden"
                        >
                            {all ? 'Show fewer items' : `Show all ${shown.length} items`}
                        </button>
                    )}
                </>
            )}
        </Card>
    );
}

/* -------------------------------- Page -------------------------------- */

export default function Charts({ tiles = [], charts = [] }) {
    // Bar lists sit two per row. If one is left alone at the end of a run, it stretches across the row.
    const stretch = new Set();
    let run = [];
    const flush = () => {
        if (run.length % 2 === 1) stretch.add(run[run.length - 1]);
        run = [];
    };
    charts.forEach((c, i) => (c.type === 'bars' ? run.push(i) : flush()));
    flush();

    return (
        <div className="mt-4 space-y-4">
            {tiles.length > 0 && (
                <dl className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${tiles.length === 3 || tiles.length === 6 ? 'xl:grid-cols-3' : 'xl:grid-cols-4'}`}>
                    {tiles.map((t) => <Tile key={t.label} tile={t} />)}
                </dl>
            )}

            {charts.length > 0 && (
                <div className="grid gap-3 lg:grid-cols-2">
                    {charts.map((chart, i) => {
                        if (chart.type === 'trends') return <Trends key={chart.title} chart={chart} />;
                        // key: reset the hover state when the data changes
                        if (chart.type === 'columns') return <Columns key={chart.title + chart.data.length} chart={chart} />;

                        return <Bars key={chart.title} chart={chart} wide={stretch.has(i)} />;
                    })}
                </div>
            )}
        </div>
    );
}