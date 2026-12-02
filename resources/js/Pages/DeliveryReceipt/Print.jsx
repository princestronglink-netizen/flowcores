import { useEffect, useState } from 'react';
import { Head } from '@inertiajs/react';
import { Printer } from 'lucide-react';

const fmtDate = (v) =>
    v ? new Date(v).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '';

/*
 * The DR booklet is pre-printed, so only the DATA is printed.
 * Positions come from config/delivery_receipt.php (millimetres).
 *
 * Responsive change: on SCREEN the sheet is scaled down to fit narrow screens (zoom).
 * The zoom is switched off in @media print, so the printed positions are untouched.
 */
export default function Print({ dr }) {
    const L = dr.layout;
    const T = L.table;
    const isVoid = dr.status === 'cancelled';

    // Fit the sheet to the screen width on phones / small tablets (preview only).
    const [zoom, setZoom] = useState(1);
    useEffect(() => {
        const sheetPx = (L.paper_width / 25.4) * 96;
        const fit = () => setZoom(Math.min(1, (window.innerWidth - 16) / sheetPx));
        fit();
        window.addEventListener('resize', fit);
        return () => window.removeEventListener('resize', fit);
    }, [L.paper_width]);

    // Items, then the closing lines.
    const lines = [
        ...dr.rows,
        { description: 'NOTHING TO FOLLOW***', bold: true },
        ...(dr.partial ? [{ description: 'PARTIAL DELIVERY', bold: true }] : []),
    ].slice(0, T.lines);

    const css = `
@page { size: ${L.paper_width}mm ${L.paper_height}mm; margin: 0; }

.dr-sheet {
    position: relative;
    width: ${L.paper_width}mm;
    height: ${L.paper_height - 0.5}mm;
    margin: 0 auto;
    overflow: hidden;
    background: #fff;
    color: #000;
    font-family: 'Aptos Narrow', 'Arial Narrow', Arial, sans-serif;
    font-size: ${L.font_size}pt;
    line-height: 1;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
}
.dr-data { position: absolute; left: ${L.offset_x}mm; top: ${L.offset_y}mm; }
.dr-t { position: absolute; white-space: nowrap; overflow: hidden; }

@media screen {
    .dr-stage { overflow-x: hidden; }
    .dr-sheet { box-shadow: 0 0 0 1px #cbd5e1; zoom: var(--dr-zoom, 1); }
}
@media print {
    html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
    .no-print { display: none !important; }
    .dr-sheet { zoom: 1 !important; }
}
`;

    // A text sitting on a blank line (y = the line).
    const field = (key, value) => (
        <div
            className="dr-t"
            style={{ left: `${L[key].x}mm`, top: `${L[key].y - 5}mm`, width: `${L[key].width}mm`, height: '5mm', display: 'flex', alignItems: 'flex-end' }}
        >
            {value}
        </div>
    );

    // A text inside one table cell. Long descriptions get a smaller font so nothing is cut off.
    const cell = (col, index, value, extra = {}) => (
        <div
            className="dr-t"
            style={{
                left: `${T[col].x}mm`,
                top: `${T.top + index * T.row_height}mm`,
                width: `${T[col].width}mm`,
                height: `${T.row_height}mm`,
                lineHeight: `${T.row_height}mm`,
                ...extra,
            }}
        >
            {value}
        </div>
    );

    return (
        <div className="min-h-screen bg-slate-100 p-2 pb-28 print:min-h-0 print:bg-white print:p-0 sm:p-4 sm:pb-4">
            <Head title={`DR ${dr.number}`} />
            <style>{css}</style>

            {/* Instructions */}
            <div className="no-print mb-3 space-y-2 text-center text-sm text-slate-700 sm:mb-4">
                {isVoid ? (
                    <p className="font-semibold text-red-600">DR {dr.number} is VOID and can't be printed.</p>
                ) : (
                    <>
                        <p>
                            Load the blank form with number <b>{dr.number}</b>.
                        </p>
                        <p className="text-xs text-slate-500">In the print window set Margins: None and Scale: 100%.</p>
                    </>
                )}
            </div>

            {/* Phones: Print stays pinned to the bottom. sm+: centered under the instructions, as before. */}
            {!isVoid && (
                <div className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:static sm:mb-4 sm:border-0 sm:bg-transparent sm:p-0 sm:text-center sm:backdrop-blur-none">
                    <button
                        onClick={() => window.print()}
                        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-[#667292] px-4 py-2 text-white sm:w-auto"
                    >
                        <Printer className="h-4 w-4" />
                        Print
                    </button>
                </div>
            )}

            {!isVoid && (
                <div className="dr-stage" style={{ '--dr-zoom': zoom }}>
                    <div className="dr-sheet">
                        <div className="dr-data">
                            {field('client', dr.client)}
                            {field('tin', dr.tin)}
                            {field('address', dr.address)}
                            {field('date', fmtDate(dr.date))}
                            {field('terms', dr.terms)}

                            {lines.map((r, i) => (
                                <div key={i}>
                                    {cell('qty', i, r.qty, { textAlign: 'center' })}
                                    {cell('unit', i, r.unit, { textAlign: 'center' })}
                                    {cell('description', i, r.description, {
                                        fontWeight: r.bold ? 700 : 400,
                                        fontSize: (r.description?.length ?? 0) > 80 ? `${L.font_size - 2.5}pt` : undefined,
                                    })}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}