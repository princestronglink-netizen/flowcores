// resources/js/Pages/Report/Stock.jsx
import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import PageHeading from '@/Components/PageHeading';
import PageCard from '@/Components/PageCard';
import PageToolbar from '@/Components/PageToolbar';
import useServerFilters from '@/Hooks/useServerFilters';
import { EmptyState, FilterBar, FilterSelect, SearchBox } from '@/Components/Index';
import { Button } from '@/Components/ui/Button';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/Components/ui/table';
import { cx } from '@/Components/ui/kit';
import { Head, router } from '@inertiajs/react';
import { useState } from 'react';
import {
    ArrowLeftRight, BarChart3, BookOpen, ChevronLeft, ChevronRight, CalendarRange, ChevronDown, Download, Info, Layers, Lightbulb,
    PackageCheck, PackagePlus, Printer, ReceiptText, Tag, TrendingUp, Wallet,
} from 'lucide-react';
import Charts from './Charts';
import { formatCell } from './format';

// 'monthly' uses a month count instead of two dates.
const DATED = ['overview', 'flow', 'movements', 'receipts', 'expenses', 'sales', 'prices'];

/** Reports grouped by the question they answer. `q` is the question, `use` says when to pick it. */
const GROUPS = [
    {
        title: 'How much do we have?',
        items: [
            { key: 'on_hand', Icon: PackageCheck, q: 'What do we have right now?', use: 'Use it to check what to buy more of.' },
            { key: 'overview', Icon: BarChart3, q: 'Give me the quick picture.', use: 'Use it for a fast check of everything.' },
        ],
    },
    {
        title: 'How did stock change?',
        items: [
            { key: 'flow', Icon: ArrowLeftRight, q: 'What came in and what went out?', use: 'Use it to explain why stock went up or down.' },
            { key: 'monthly', Icon: Layers, q: 'How did each item do, month by month?', use: 'Use it to find fast and slow items.' },
            { key: 'movements', Icon: ReceiptText, q: 'Show me every change, one by one.', use: 'Use it to find out who changed what.' },
            { key: 'receipts', Icon: PackagePlus, q: 'What did our suppliers deliver?', use: 'Use it to check deliveries.' },
        ],
    },
    {
        title: 'What about money?',
        items: [
            { key: 'sales', Icon: TrendingUp, q: 'How much did we sell and earn?', use: 'Use it to see profit per item.' },
            { key: 'expenses', Icon: Wallet, q: 'How much did we spend or lose on stock?', use: 'Use it to see what stock cost us.' },
            { key: 'prices', Icon: Tag, q: 'Did our buying prices change?', use: 'Use it to spot price hikes from suppliers.' },
        ],
    },
];

const HINTS = {
    monthly: 'Each item, month by month. The last column shows what you have today.',
    overview: 'Stock, money spent, sales and losses on one page.',
    expenses: 'What you paid for stock, and the value of stock that was lost. Rent, salaries and other bills are not tracked here.',
    sales: 'What was sold (minus anything returned), compared with what the stock cost you.',
    prices: 'Every time the price you pay a supplier changed.',
    on_hand: 'How many of every item you have today.',
    flow: 'Stock at the start, what was added, what was taken out, and stock at the end.',
    movements: 'Every time stock went up or down, oldest first.',
    receipts: 'Everything suppliers delivered, by the date you received it.',
};

/** A short example for each report, so the numbers are easy to picture. */
const EXAMPLES = {
    on_hand: 'Cement 40kg: 12 bags left, buy more when it reaches 20. Status shows “Low stock”.',
    overview: '“800 items came in, 650 went out, and 14 sizes are running low.”',
    flow: 'Cement started at 100 bags, 50 were received, 70 were sent out, so it ended at 80.',
    monthly: 'Cement 40kg: 120 bags in July, 90 in August, 150 in September. Total 360, average 120.',
    movements: '“Nov 3, Cement, sent to customer, −10, by Ana.”',
    receipts: '“Nov 3, from ABC Supplier, 50 bags of cement.”',
    sales: 'You sold 100 bags for ₱40,000 that cost you ₱30,000, so your profit is ₱10,000 (25%).',
    expenses: 'You bought ₱50,000 of stock, and ₱2,000 worth was damaged.',
    prices: 'Cement went from ₱280 to ₱300 on Nov 3. That is up ₱20 (+7.1%).',
};

/** Explains the columns of each report. Wording matches the column names shown in the table. */
const GLOSSARY = {
    flow: [
        ['Stock at start', 'How many you had on the first day.'],
        ['Received, First-time stock, Returned by customers, Corrected up', 'Everything that added stock.'],
        ['Sent to customers, Taken out, Corrected down', 'Everything that removed stock.'],
        ['Stock at end', 'Start + added − removed. How many you had on the last day.'],
        ['Returned and thrown away', 'Items that came back but could not be resold. They are not counted in the balance.'],
        ['Stock today', 'How many you have right now. This can differ from “Stock at end” if the period ended in the past.'],
    ],
    on_hand: [
        ['Buy more at', 'When stock drops to this number or below, it is time to order more.'],
        ['Status', 'Out of stock = none left. Low stock = at or below “Buy more at”. In stock = enough.'],
        ['Value of stock', 'How many you have × what you paid for each. Items with no buying price are left out.'],
    ],
    sales: [
        ['Sales (before VAT)', 'What customers paid, not counting VAT.'],
        ['Cost', 'What the sold items cost you to buy.'],
        ['Profit', 'Sales minus cost.'],
        ['Profit %', 'Profit as a share of sales. 25% means you keep ₱25 of every ₱100 sold.'],
        ['Sold without a known cost', 'Items sold with no buying price on record. They are left out of profit.'],
    ],
    expenses: [
        ['Purchase', 'Stock you bought from a supplier, at the price you paid.'],
        ['Loss', 'Stock that was damaged, lost, expired or thrown away.'],
        ['No grand total', 'Lost stock was already bought, so adding both would count it twice.'],
    ],
    monthly: [
        ['Total and Average per month', 'Added up across the months shown. They are not shown for “Stock left at month end”.'],
        ['Stock today', 'How many you have right now.'],
        ['Per size or per item', '“Per size” shows each size on its own row. “Per item” adds all sizes of an item together.'],
    ],
    prices: [
        ['Old price / New price', 'The price you paid before, and after, the change.'],
        ['Change and Change %', 'How much it went up (+) or down (−).'],
        ['Source', '“Stock in” = the price was entered when you received stock. “Manual” = someone edited it.'],
    ],
};

/** Words that appear in many reports. */
const COMMON = [
    ['Size', 'One version of an item, such as the 40kg bag or the 1 litre can. Stock is counted per size.'],
    ['Unit', 'How the size is counted, such as bag, piece or box.'],
    ['VAT', 'Sales tax. Sales and profit figures leave it out.'],
];

const PRESETS = [
    { label: 'Last 7 days', days: 6 },
    { label: 'Last 30 days', days: 29 },
    { label: 'Last 90 days', days: 89 },
    { label: 'This year', year: true },
];

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const dateCls =
    'min-h-11 rounded-md border border-slate-200 bg-white px-3 text-base text-slate-700 sm:min-h-0 sm:h-9 sm:text-sm';

const STATUS_BADGE = {
    'Out of stock': 'bg-red-50 text-red-700 ring-red-200',
    'Low stock': 'bg-amber-50 text-amber-800 ring-amber-200',
    'In stock': 'bg-emerald-50 text-emerald-700 ring-emerald-200',
};

/** One plain sentence that says what the report found. */
function headline(key, report, applied) {
    const tile = (label) => report.tiles?.find((t) => t.label === label)?.value;
    const n = (v) => formatCell(v ?? 0, { num: true });
    const peso = (v) => formatCell(v ?? 0, { num: true, money: true });
    const t = report.totals ?? {};
    const span = `${applied.from} to ${applied.to}`;

    switch (key) {
        case 'overview': {
            const restock = tile('Sizes needing restock');
            return `From ${span}, ${n(tile('Units in'))} items came in and ${n(tile('Units out'))} went out. You have ${n(tile('Units in stock now'))} in stock now${restock ? `, and ${n(restock)} sizes are running low or out` : ''}.`;
        }
        case 'on_hand':
            return `${n(report.count)} sizes are listed, with ${n(t.stock)} items in total${t.stock_value !== undefined ? `, worth ${peso(t.stock_value)}` : ''}.`;
        case 'flow':
            return `Stock went from ${n(t.opening)} to ${n(t.closing)} between ${span}. ${n(t.delivered)} items were sent to customers.`;
        case 'sales':
            return `You sold ${peso(tile('Sales (ex VAT)'))} and earned a profit of ${peso(tile('Gross profit'))} from ${span}.`;
        case 'expenses':
            return `You spent ${peso(tile('Stock purchases'))} on stock and lost ${peso(tile('Stock losses'))} worth of it from ${span}.`;
        case 'receipts':
            return `Suppliers delivered ${n(t.quantity)} items from ${span}.`;
        case 'movements':
            return `${n(report.count)} stock changes from ${span}.`;
        case 'prices':
            return `${n(tile('Price increases'))} prices went up and ${n(tile('Price decreases'))} went down from ${span}.`;
        case 'monthly':
            return `You have ${n(tile('Current stock (units)'))} items in stock now. The table shows the last ${applied.months} months.`;
        default:
            return `${n(report.count)} rows.`;
    }
}

function Cell({ column, value }) {
    if (column.key === 'status' && STATUS_BADGE[value]) {
        return (
            <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS_BADGE[value]}`}>
                {value}
            </span>
        );
    }

    if (value === null || value === undefined || value === '') return <span className="text-slate-300">—</span>;

    const text = formatCell(value, column);

    if (column.num && Number(value) < 0) return <span className="text-red-600">{text}</span>;
    if (column.num && Number(value) === 0 && !column.money) return <span className="text-slate-400">{text}</span>;
    if (column.key === 'item') return <span className="font-medium text-slate-900">{text}</span>;

    return text;
}

const PAGE_SIZE = 25;

/** The table, 25 rows at a time, so a long list stays easy to scan. */
function ReportTable({ report }) {
    const [page, setPage] = useState(0);
    const hasTotals = Object.keys(report.totals).length > 0;
    const total = report.rows.length;
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const from = page * PAGE_SIZE;
    const rows = report.rows.slice(from, from + PAGE_SIZE);

    if (report.count === 0) {
        return (
            <div className="py-8">
                <EmptyState title="Nothing to show" hint="Try a longer date range, or clear the search and category filters." />
            </div>
        );
    }

    return (
        <>
            <div className="max-h-[70vh] overflow-auto">
                <Table>
                    <TableHeader>
                        <TableRow>
                            {report.columns.map((c) => (
                                <TableHead key={c.key} className={cx('sticky top-0 z-10 whitespace-nowrap bg-slate-50', c.num && 'text-right')}>
                                    {c.label}
                                </TableHead>
                            ))}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {rows.map((row, i) => (
                            <TableRow key={from + i} className={cx(i % 2 === 1 && 'bg-slate-50/60', row.status === 'Out of stock' && 'bg-red-50/50')}>
                                {report.columns.map((c) => (
                                    <TableCell key={c.key} className={cx('whitespace-nowrap', c.num && 'text-right tabular-nums')}>
                                        <Cell column={c} value={row[c.key]} />
                                    </TableCell>
                                ))}
                            </TableRow>
                        ))}

                        {/* Totals cover ALL rows, not only the ones shown */}
                        {hasTotals && (
                            <TableRow className="bg-blue-50 font-semibold hover:bg-blue-50">
                                {report.columns.map((c, i) => (
                                    <TableCell key={c.key} className={cx('whitespace-nowrap', c.num && 'text-right tabular-nums')}>
                                        {i === 0 ? 'Total (all rows)' : c.key in report.totals ? formatCell(report.totals[c.key], c) : ''}
                                    </TableCell>
                                ))}
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>

            {pages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
                    <span>
                        Rows {from + 1} to {Math.min(from + PAGE_SIZE, total)} of {total}
                    </span>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setPage((p) => Math.max(0, p - 1))}
                            disabled={page === 0}
                            className="inline-flex min-h-9 items-center gap-1 rounded-md border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            <ChevronLeft className="size-4" aria-hidden="true" /> Previous
                        </button>
                        <span className="tabular-nums">Page {page + 1} of {pages}</span>
                        <button
                            type="button"
                            onClick={() => setPage((p) => Math.min(pages - 1, p + 1))}
                            disabled={page === pages - 1}
                            className="inline-flex min-h-9 items-center gap-1 rounded-md border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            Next <ChevronRight className="size-4" aria-hidden="true" />
                        </button>
                    </div>
                </div>
            )}
        </>
    );
}

const Step = ({ n, children }) => (
    <li className="flex items-center gap-2">
        <span className="grid size-5 place-items-center rounded-full bg-slate-900 text-[11px] font-semibold text-white">{n}</span>
        {children}
    </li>
);

export default function Stock({ report, reports, types, categories = [], metrics = {}, filters: applied, canExport = false }) {
    const [filters, setFilter] = useServerFilters(route('reports.stock.index'), applied);

    // Download and print use the filters the server actually applied, so they match the screen.
    const exportUrl = route('reports.stock.export', applied);
    const printUrl = route('reports.stock.print', applied);

    const isEmpty = report.count === 0;
    const action = 'min-h-11 w-full sm:min-h-0 sm:w-auto';
    const glossary = [...(GLOSSARY[applied.report] ?? []), ...COMMON];

    // Date shortcuts set both dates in one request.
    const preset = (p) => {
        const to = new Date();
        const from = p.year ? new Date(to.getFullYear(), 0, 1) : new Date(to.getTime() - p.days * 86400000);
        router.get(route('reports.stock.index'), { ...applied, from: iso(from), to: iso(to) }, {
            preserveState: true, preserveScroll: true, replace: true,
        });
    };

    return (
        <AuthenticatedLayout header={<PageHeading title="Stock reports" subtitle="Choose what you want to know. We show the answer in plain words, numbers and graphs." />}>
            <Head title="Stock reports" />

            <PageCard
                toolbar={
                    canExport && (
                        <PageToolbar>
                            {/* Plain links: a file download must not go through Inertia */}
                            <a href={exportUrl} className="block w-full sm:w-auto">
                                <Button variant="brand" className={action} disabled={isEmpty}>
                                    <Download />
                                    Download Excel
                                </Button>
                            </a>
                            <a href={printUrl} target="_blank" rel="noreferrer" className="block w-full sm:w-auto">
                                <Button variant="outline" className={action} disabled={isEmpty}>
                                    <Printer />
                                    Print / PDF
                                </Button>
                            </a>
                        </PageToolbar>
                    )
                }
            >
                <div className="space-y-5 p-3 sm:p-5">
                    {/* How it works: three real steps */}
                    <ol className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-600">
                        <Step n={1}>Choose a report</Step>
                        <Step n={2}>Pick the dates or filters</Step>
                        <Step n={3}>Read it here, or download it</Step>
                    </ol>

                    {/* 1. Choose a report */}
                    <section aria-label="Choose a report" className="space-y-3">
                        {GROUPS.map((group) => {
                            const items = group.items.filter((i) => reports[i.key]);
                            if (!items.length) return null;

                            return (
                                <div key={group.title}>
                                    <h2 className="mb-1.5 text-sm font-semibold text-slate-700">{group.title}</h2>
                                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
                                        {items.map(({ key, Icon, q, use }) => {
                                            const on = filters.report === key;

                                            return (
                                                <button
                                                    key={key}
                                                    type="button"
                                                    aria-pressed={on}
                                                    onClick={() => setFilter('report', key)}
                                                    className={cx(
                                                        'flex items-start gap-3 rounded-xl border p-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-blue-400',
                                                        on
                                                            ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500'
                                                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50',
                                                    )}
                                                >
                                                    <span className={cx('grid size-8 shrink-0 place-items-center rounded-lg', on ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600')}>
                                                        <Icon className="size-4" aria-hidden="true" />
                                                    </span>
                                                    <span className="min-w-0">
                                                        <span className="block text-sm font-semibold text-slate-900">{q}</span>
                                                        <span className="mt-0.5 block text-xs leading-snug text-slate-500">
                                                            {reports[key]}. {use}
                                                        </span>
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            );
                        })}
                    </section>

                    {/* 2. Narrow it down */}
                    <section aria-label="Filters" className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                        {DATED.includes(filters.report) && (
                            <div className="mb-3 flex flex-wrap items-center gap-2">
                                <CalendarRange className="size-4 text-slate-400" aria-hidden="true" />
                                <span className="text-xs text-slate-600">Which dates?</span>
                                {PRESETS.map((p) => (
                                    <button
                                        key={p.label}
                                        type="button"
                                        onClick={() => preset(p)}
                                        className="min-h-9 rounded-full border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                                    >
                                        {p.label}
                                    </button>
                                ))}
                            </div>
                        )}

                        <FilterBar>
                            {DATED.includes(filters.report) && (
                                <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                                    <input
                                        type="date"
                                        aria-label="From date"
                                        value={filters.from}
                                        onChange={(e) => e.target.value && setFilter('from', e.target.value)}
                                        className={dateCls}
                                    />
                                    <span className="text-sm text-slate-500">to</span>
                                    <input
                                        type="date"
                                        aria-label="To date"
                                        value={filters.to}
                                        onChange={(e) => e.target.value && setFilter('to', e.target.value)}
                                        className={dateCls}
                                    />
                                </div>
                            )}

                            {filters.report === 'monthly' && (
                                <>
                                    <FilterSelect label="What should we count?" value={filters.metric} onChange={(v) => setFilter('metric', v)}>
                                        {Object.entries(metrics).map(([key, label]) => (
                                            <option key={key} value={key}>{label}</option>
                                        ))}
                                    </FilterSelect>
                                    <FilterSelect label="How many months?" value={filters.months} onChange={(v) => setFilter('months', v)}>
                                        {['3', '6', '12', '24'].map((n) => (
                                            <option key={n} value={n}>Last {n} months</option>
                                        ))}
                                    </FilterSelect>
                                    <FilterSelect label="One row for each…" value={filters.group} onChange={(v) => setFilter('group', v)}>
                                        <option value="size">Size</option>
                                        <option value="item">Item (all sizes together)</option>
                                    </FilterSelect>
                                </>
                            )}

                            <SearchBox
                                value={filters.search}
                                onChange={(v) => setFilter('search', v)}
                                placeholder="Search item, brand or size"
                                label="Search items"
                            />

                            <FilterSelect label="Only this category" value={filters.category} onChange={(v) => setFilter('category', v)}>
                                <option value="">All categories</option>
                                <option value="none">No category</option>
                                {categories.map((c) => (
                                    <option key={c.id} value={c.id}>{c.category_name}</option>
                                ))}
                            </FilterSelect>

                            {filters.report === 'on_hand' && (
                                <FilterSelect label="Which stock?" value={filters.status} onChange={(v) => setFilter('status', v)}>
                                    <option value="all">All stock</option>
                                    <option value="restock">Running low or out</option>
                                    <option value="out">Out of stock only</option>
                                </FilterSelect>
                            )}

                            {filters.report === 'flow' && (
                                <FilterSelect label="Which items?" value={filters.activity} onChange={(v) => setFilter('activity', v)}>
                                    <option value="all">All items</option>
                                    <option value="moved">Only items with changes</option>
                                </FilterSelect>
                            )}

                            {filters.report === 'movements' && (
                                <FilterSelect label="Which kind of change?" value={filters.type} onChange={(v) => setFilter('type', v)}>
                                    <option value="">All kinds</option>
                                    {Object.entries(types).map(([key, label]) => (
                                        <option key={key} value={key}>{label}</option>
                                    ))}
                                </FilterSelect>
                            )}
                        </FilterBar>
                    </section>

                    {/* 3. The answer in one sentence + an example */}
                    {!isEmpty && (
                        <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3.5">
                            <div className="flex gap-3">
                                <Lightbulb className="mt-0.5 size-5 shrink-0 text-blue-600" aria-hidden="true" />
                                <div>
                                    <p className="text-sm font-medium text-slate-900">{headline(applied.report, report, applied)}</p>
                                    <p className="mt-0.5 text-xs text-slate-600">{HINTS[applied.report]}</p>
                                </div>
                            </div>
                            {EXAMPLES[applied.report] && (
                                <p className="mt-2 border-t border-blue-100 pt-2 text-xs text-slate-600">
                                    <span className="font-medium text-slate-700">Example: </span>
                                    {EXAMPLES[applied.report]}
                                </p>
                            )}
                        </div>
                    )}

                    {/* 4. Numbers and graphs */}
                    <Charts tiles={report.tiles} charts={report.charts} />

                    {/* 5. The full table. Not shown for Stock history: the graphs above are enough on screen,
                        and Download Excel / Print still contain every row. */}
                    {applied.report !== 'movements' && (
                    <section aria-label="Report table" className="rounded-xl border border-slate-200 bg-white">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
                            <div>
                                <h2 className="text-sm font-semibold text-slate-900">Full list: {reports[applied.report]}</h2>
                                <p className="text-xs text-slate-500">
                                    {report.count} {report.count === 1 ? 'row' : 'rows'}
                                    {report.count > report.rows.length && ` · showing the first ${report.rows.length}`}
                                </p>
                            </div>
                            {report.count > report.rows.length && canExport && (
                                <p className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs text-amber-800">
                                    <Info className="size-3.5" aria-hidden="true" />
                                    Download or print to get all {report.count} rows
                                </p>
                            )}
                        </div>

                        <ReportTable key={JSON.stringify(applied)} report={report} />
                    </section>
                    )}

                    {/* 6. Plain-language help, always available */}
                    <details className="group rounded-xl border border-slate-200 bg-white">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-slate-900">
                            <span className="inline-flex items-center gap-2">
                                <BookOpen className="size-4 text-slate-500" aria-hidden="true" />
                                What do these words mean?
                            </span>
                            <ChevronDown className="size-4 text-slate-400 transition-transform group-open:rotate-180" aria-hidden="true" />
                        </summary>
                        <dl className="grid gap-x-6 gap-y-3 border-t border-slate-100 px-4 py-4 sm:grid-cols-2">
                            {glossary.map(([term, meaning]) => (
                                <div key={term}>
                                    <dt className="text-xs font-semibold text-slate-900">{term}</dt>
                                    <dd className="mt-0.5 text-xs leading-relaxed text-slate-600">{meaning}</dd>
                                </div>
                            ))}
                        </dl>
                    </details>
                </div>
            </PageCard>
        </AuthenticatedLayout>
    );
}