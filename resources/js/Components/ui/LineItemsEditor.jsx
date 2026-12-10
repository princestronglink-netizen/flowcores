// resources/js/Components/ui/LineItemsEditor.jsx
import { useMemo, useState } from 'react';
import { Package, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/Components/ui/Button';
import SearchSelect from '@/Components/ui/SearchSelect';
import { Panel, IconButton, cx, input, currency } from '@/Components/ui/kit';
import { specOf } from '@/Components/Item/itemStock';

/* ------------------------------ helpers ------------------------------ */

const blankLine = (priceField) => ({
    item_id: '',
    item_brand_id: '',
    item_variant_id: '',
    quantity: 1,
    [priceField]: '',
});

/**
 * Server lines -> form lines. One blank line when there are none.
 * Needs `variant.brand` loaded on each line (TransactionController::edit does this).
 */
export function linesFromServer(lines = [], priceField = 'unit_price') {
    if (!lines || lines.length === 0) return [blankLine(priceField)];

    return lines.map((l) => ({
        item_id: l.variant?.brand?.item_id ?? '',
        item_brand_id: l.variant?.item_brand_id ?? l.variant?.brand?.id ?? '',
        item_variant_id: l.item_variant_id ?? '',
        quantity: l.quantity ?? 1,
        [priceField]: l[priceField] ?? '',
    }));
}

/** How many lines repeat a variant that an earlier line already uses. */
export function duplicateLineCount(lines = []) {
    const seen = new Set();
    let dupes = 0;
    lines.forEach((l) => {
        const id = String(l.item_variant_id ?? '');
        if (!id) return;
        if (seen.has(id)) dupes += 1;
        seen.add(id);
    });
    return dupes;
}

const decimalOnly = (v) => {
    const [whole, ...rest] = String(v).replace(/[^\d.]/g, '').split('.');
    return rest.length ? `${whole}.${rest.join('').slice(0, 2)}` : whole;
};

// 16px text on phones stops iOS from zooming into a field when it is focused.
const mobileText = ' !text-base sm:!text-sm';
const tall = ' min-h-11 sm:min-h-0';
const mobileLabel = 'mb-1 block text-xs font-medium text-slate-500 md:hidden';
const GRID = 'md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.3fr)_80px_110px_100px_32px]';

/* ------------------------------ component ------------------------------ */

export default function LineItemsEditor({
    items = [],
    onChange,
    catalog = [],
    errors = {},
    clearErrors = () => {},
    priceField = 'unit_price',
    priceLabel = 'Unit price',
    title = 'Line items',
    description,
    locked = false,
    delivered = null, // array: delivered quantity per line (locked orders)
    notice = null,
}) {
    const [categoryId, setCategoryId] = useState('');

    // variantId -> { item, brand, variant }, so a line can be resolved from its variant alone.
    const lookup = useMemo(() => {
        const map = {};
        catalog.forEach((item) =>
            (item.brands ?? []).forEach((brand) =>
                (brand.variants ?? []).forEach((variant) => {
                    map[String(variant.id)] = { item, brand, variant };
                }),
            ),
        );
        return map;
    }, [catalog]);

    const categories = useMemo(() => {
        const seen = new Map();
        catalog.forEach((i) => i.category && seen.set(i.category.id, i.category.category_name));
        return [...seen.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
    }, [catalog]);

    const itemOptions = useMemo(
        () =>
            catalog
                .filter((i) => !categoryId || String(i.item_category_id) === String(categoryId))
                .map((i) => ({ value: i.id, label: i.item_name })),
        [catalog, categoryId],
    );

    const findItem = (id) => catalog.find((i) => String(i.id) === String(id));
    const findBrand = (itemId, brandId) =>
        findItem(itemId)?.brands?.find((b) => String(b.id) === String(brandId));

    const brandOptions = (itemId) =>
        (findItem(itemId)?.brands ?? []).map((b) => ({ value: b.id, label: b.brand_name }));

    // The fix: the label includes the variation (and unit and size), not only unit and size.
    const variantOptions = (itemId, brandId) =>
        (findBrand(itemId, brandId)?.variants ?? []).map((v) => ({
            value: v.id,
            label: specOf(v),
            hint: `${v.stock} in stock`,
        }));

    // A line loaded from the server may only know its variant: fill in item and brand from the catalog.
    const resolved = (line) => {
        if (line.item_id && line.item_brand_id) return line;
        const hit = lookup[String(line.item_variant_id)];
        return hit ? { ...line, item_id: hit.item.id, item_brand_id: hit.brand.id } : line;
    };

    /* ---- editing ---- */
    const setLine = (index, patch, errorKeys = []) => {
        onChange(items.map((l, i) => (i === index ? { ...resolved(l), ...patch } : l)));
        if (errorKeys.length) clearErrors(...errorKeys.map((k) => `items.${index}.${k}`));
    };

    const pickItem = (index, itemId) =>
        setLine(index, { item_id: itemId, item_brand_id: '', item_variant_id: '' }, ['item_variant_id']);

    const pickBrand = (index, brandId) =>
        setLine(index, { item_brand_id: brandId, item_variant_id: '' }, ['item_variant_id']);

    const pickVariant = (index, variantId) => setLine(index, { item_variant_id: variantId }, ['item_variant_id']);

    const addLine = () => onChange([...items, blankLine(priceField)]);
    const removeLine = (index) => onChange(items.filter((_, i) => i !== index));

    /* ---- numbers ---- */
    const subtotalOf = (l) => (Number(l.quantity) || 0) * (Number(l[priceField]) || 0);
    const total = items.reduce((s, l) => s + subtotalOf(l), 0);

    // Which lines repeat a variant used above them.
    const duplicateRows = useMemo(() => {
        const seen = new Set();
        return items.map((l) => {
            const id = String(l.item_variant_id ?? '');
            if (!id) return false;
            const dupe = seen.has(id);
            seen.add(id);
            return dupe;
        });
    }, [items]);

    const err = (i, f) => errors[`items.${i}.${f}`];

    return (
        <Panel
            title={title}
            description={description}
            icon={Package}
            bodyClass="p-0"
            actions={
                !locked && categories.length > 0 ? (
                    <select
                        aria-label="Filter items by category"
                        value={categoryId}
                        onChange={(e) => setCategoryId(e.target.value)}
                        className={input(false) + mobileText + tall + ' w-auto'}
                    >
                        <option value="">All categories</option>
                        {categories.map((c) => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                    </select>
                ) : undefined
            }
        >
            {notice && <div className="p-4 pb-0">{notice}</div>}

            {typeof errors.items === 'string' && (
                <p className="px-4 pt-3 text-xs text-red-600 sm:px-5">{errors.items}</p>
            )}

            {/* Column headers (md and up) */}
            <div className={cx('mt-4 hidden gap-3 border-y border-slate-100 bg-slate-50 px-5 py-2 text-xs font-medium text-slate-500 md:grid', GRID)}>
                <span>Item</span>
                <span>Brand</span>
                <span>Variant</span>
                <span>Qty</span>
                <span>{priceLabel}</span>
                <span className="text-right">Subtotal</span>
                <span />
            </div>

            <ul className="divide-y divide-slate-100">
                {items.map((raw, index) => {
                    const line = resolved(raw);
                    const dupe = duplicateRows[index];
                    const variantError = err(index, 'item_variant_id');
                    const doneQty = delivered?.[index];

                    return (
                        <li
                            key={index}
                            className={cx(
                                'grid grid-cols-2 gap-x-3 gap-y-3 px-4 py-3 md:items-start sm:px-5',
                                GRID,
                                dupe && 'bg-amber-50/60',
                            )}
                        >
                            {/* Item */}
                            <div className="col-span-2 min-w-0 md:col-span-1">
                                <span className={mobileLabel}>Item</span>
                                <SearchSelect
                                    ariaLabel="Item"
                                    placeholder="Select an item"
                                    searchPlaceholder="Type an item name"
                                    emptyText="No items found"
                                    options={itemOptions}
                                    value={line.item_id}
                                    onChange={(v) => pickItem(index, v)}
                                    disabled={locked}
                                    inputClassName={input(variantError && !line.item_id) + mobileText + tall}
                                />
                            </div>

                            {/* Brand */}
                            <div className="col-span-2 min-w-0 md:col-span-1">
                                <span className={mobileLabel}>Brand</span>
                                <SearchSelect
                                    ariaLabel="Brand"
                                    placeholder={line.item_id ? 'Select a brand' : 'Pick an item first'}
                                    searchPlaceholder="Type a brand"
                                    emptyText="No brands found"
                                    options={brandOptions(line.item_id)}
                                    value={line.item_brand_id}
                                    onChange={(v) => pickBrand(index, v)}
                                    disabled={locked || !line.item_id}
                                    inputClassName={input(variantError && !line.item_brand_id) + mobileText + tall}
                                />
                            </div>

                            {/* Variant */}
                            <div className="col-span-2 min-w-0 md:col-span-1">
                                <span className={mobileLabel}>Variant</span>
                                <SearchSelect
                                    ariaLabel="Variant"
                                    placeholder={line.item_brand_id ? 'Select a variant' : 'Pick a brand first'}
                                    searchPlaceholder="Type a variation, size or unit"
                                    emptyText="No variants found"
                                    options={variantOptions(line.item_id, line.item_brand_id)}
                                    value={line.item_variant_id}
                                    onChange={(v) => pickVariant(index, v)}
                                    disabled={locked || !line.item_brand_id}
                                    inputClassName={input(variantError || dupe) + mobileText + tall}
                                />
                                {dupe && (
                                    <p className="mt-1 text-xs text-amber-700">
                                        This item and variant is already on another line.
                                    </p>
                                )}
                                {variantError && <p className="mt-1 text-xs text-red-600">{variantError}</p>}
                            </div>

                            {/* Qty */}
                            <div className="min-w-0">
                                <span className={mobileLabel}>Qty</span>
                                <input
                                    type="number"
                                    inputMode="numeric"
                                    min="1"
                                    step="1"
                                    aria-label="Quantity"
                                    value={line.quantity}
                                    disabled={locked}
                                    onChange={(e) => setLine(index, { quantity: e.target.value }, ['quantity'])}
                                    className={input(err(index, 'quantity')) + mobileText + tall}
                                />
                                {typeof doneQty === 'number' && (
                                    <p className="mt-1 text-xs text-slate-500">{doneQty} delivered</p>
                                )}
                                {err(index, 'quantity') && <p className="mt-1 text-xs text-red-600">{err(index, 'quantity')}</p>}
                            </div>

                            {/* Price */}
                            <div className="min-w-0">
                                <span className={mobileLabel}>{priceLabel}</span>
                                <input
                                    type="text"
                                    inputMode="decimal"
                                    placeholder="0.00"
                                    aria-label={priceLabel}
                                    value={line[priceField]}
                                    disabled={locked}
                                    onChange={(e) =>
                                        setLine(index, { [priceField]: decimalOnly(e.target.value) }, [priceField])
                                    }
                                    className={input(err(index, priceField)) + mobileText + tall + ' text-right'}
                                />
                                {err(index, priceField) && <p className="mt-1 text-xs text-red-600">{err(index, priceField)}</p>}
                            </div>

                            {/* Subtotal */}
                            <div className="flex items-center justify-between md:block md:pt-2 md:text-right">
                                <span className={mobileLabel + ' !mb-0'}>Subtotal</span>
                                <span className="text-sm font-semibold tabular-nums text-slate-900">
                                    {currency(subtotalOf(line))}
                                </span>
                            </div>

                            {/* Remove */}
                            <div className="flex items-center justify-end md:h-9">
                                {!locked && items.length > 1 && (
                                    <IconButton icon={Trash2} label="Remove line" danger onClick={() => removeLine(index)} />
                                )}
                            </div>
                        </li>
                    );
                })}
            </ul>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 sm:px-5">
                {!locked ? (
                    <Button type="button" variant="outline" onClick={addLine} className="min-h-11 sm:min-h-0">
                        <Plus />
                        Add item
                    </Button>
                ) : (
                    <span />
                )}
                <p className="text-sm text-slate-500">
                    Subtotal <b className="ml-1 text-base tabular-nums text-slate-900">{currency(total)}</b>
                </p>
            </div>
        </Panel>
    );
}