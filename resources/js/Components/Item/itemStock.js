export const TONE = { out: 'red', low: 'amber', ok: 'emerald' };
export const STATUS_LABEL = { out: 'Out of stock', low: 'Low stock', ok: 'In stock' };

/** "Crisp Berry · can · 340g" style label for a variant (variation first, blank parts skipped). */
export const specOf = (v) =>
    [v.variation, v.unit_of_measure, v.size].filter((p) => p && String(p).trim() !== '').join(' · ') || '—';

export const stockOf = (v) => Number(v.stock);

// Status is computed on the server from the reorder point
// (30-day average daily demand × (lead time + safety stock days)).
export const statusOf = (v) => v.stock_status ?? 'ok';
