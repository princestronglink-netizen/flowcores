import { Search, X } from 'lucide-react';
import { CONDITIONS } from './equipmentMeta';

const cx = (...a) => a.filter(Boolean).join(' ');

const OPTIONS = [{ value: '', label: 'All' }, ...CONDITIONS.map((c) => ({ value: c.value, label: c.label }))];

/** Same look as the pipeline BoardToolbar: search + a segmented filter. */
export default function EquipmentToolbar({ query, onQuery, condition, onCondition, shown, total }) {
    const filtering = query.trim() !== '' || condition !== '';

    return (
        <div className="flex shrink-0 flex-col gap-2 px-0.5 pb-1 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            <div className="relative w-full sm:w-80">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                <input
                    type="search"
                    value={query}
                    onChange={(e) => onQuery(e.target.value)}
                    placeholder="Search name, tag, serial or client"
                    aria-label="Search equipment"
                    className="block h-11 w-full rounded-lg border border-[#bccad6] bg-white pl-9 pr-3 text-base text-[#3a4157] shadow-sm placeholder:text-[#8d9db6] focus:border-[#667292] focus:outline-none focus:ring-2 focus:ring-[#8d9db6]/40 sm:h-10 sm:text-sm"
                />
            </div>

            <div className="-mx-0.5 max-w-full overflow-x-auto px-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <div className="inline-flex h-11 items-center gap-1 rounded-lg bg-slate-100 p-1 sm:h-10" role="group" aria-label="Filter by condition">
                    {OPTIONS.map((o) => (
                        <button
                            key={o.value || 'all'}
                            type="button"
                            aria-pressed={condition === o.value}
                            onClick={() => onCondition(o.value)}
                            className={cx(
                                'inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-md px-3 text-sm font-medium transition sm:h-8',
                                condition === o.value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800',
                            )}
                        >
                            {o.label}
                        </button>
                    ))}
                </div>
            </div>

            {filtering && (
                <div className="flex items-center justify-between gap-2 sm:justify-start">
                    <span className="text-sm text-slate-500">
                        {shown} of {total} {total === 1 ? 'unit' : 'units'}
                    </span>
                    <button
                        type="button"
                        onClick={() => {
                            onQuery('');
                            onCondition('');
                        }}
                        className="inline-flex h-9 items-center gap-1 rounded-md px-2.5 text-sm font-medium text-[#667292] transition hover:bg-[#eef1f5] sm:h-8"
                    >
                        <X className="size-4" /> Clear
                    </button>
                </div>
            )}
        </div>
    );
}