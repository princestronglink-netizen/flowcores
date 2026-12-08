// resources/js/Pages/Report/Print.jsx
import { Head } from '@inertiajs/react';
import Charts from './Charts';
import { formatCell } from './format';

export default function Print({ title, dated, filters, report, generatedAt, generatedBy }) {
    const cell = 'border border-slate-300 px-1.5 py-1 align-top';

    return (
        <div className="min-h-screen bg-white p-6 text-slate-900 print:p-0">
            <Head title={title} />
            <style>{'@page { size: A4 landscape; margin: 10mm; }'}</style>

            <div className="mb-4 flex items-start justify-between gap-4">
                <div>
                    <h1 className="text-lg font-semibold">{title}</h1>
                    <p className="text-xs text-slate-600">
                        {dated ? `${filters.from} to ${filters.to}` : `As of ${generatedAt}`} · Generated {generatedAt} by {generatedBy}
                    </p>
                    {(filters.search || filters.category) && (
                        <p className="text-xs text-slate-600">Filtered list: not all items are included.</p>
                    )}
                </div>
                <button
                    type="button"
                    onClick={() => window.print()}
                    className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white print:hidden"
                >
                    Print / Save as PDF
                </button>
            </div>

            <div className="mb-4 [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
                <Charts tiles={report.tiles} charts={report.charts} />
            </div>

            <table className="w-full border-collapse text-[10px]">
                <thead>
                    <tr>
                        {report.columns.map((c) => (
                            <th key={c.key} className={`${cell} ${c.num ? 'text-right' : 'text-left'}`}>{c.label}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {report.rows.map((row, i) => (
                        <tr key={i} className="break-inside-avoid">
                            {report.columns.map((c) => (
                                <td key={c.key} className={`${cell} ${c.num ? 'text-right tabular-nums' : ''}`}>
                                    {formatCell(row[c.key], c)}
                                </td>
                            ))}
                        </tr>
                    ))}
                    {Object.keys(report.totals).length > 0 && (
                        <tr className="font-semibold">
                            {report.columns.map((c, i) => (
                                <td key={c.key} className={`${cell} ${c.num ? 'text-right tabular-nums' : ''}`}>
                                    {i === 0 ? 'Total' : c.key in report.totals ? formatCell(report.totals[c.key], c) : ''}
                                </td>
                            ))}
                        </tr>
                    )}
                </tbody>
            </table>
        </div>
    );
}
