<?php

namespace App\Services;

use App\Models\ItemVariant;
use App\Models\StockMovement;
use App\Models\StockReceiptItem;
use App\Services\Concerns\BuildsCharts;
use App\Services\Concerns\BuildsMonthlyReport;
use App\Services\Concerns\BuildsMoneyReports;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * Builds every stock report in one shape, so the screen, the Excel file and the print page
 * always show the same numbers:
 *
 *   ['columns' => [[key, label, num, money]], 'rows' => [...], 'totals' => [key => number]]
 *
 * Labels are written in plain words on purpose. Keys (e.g. 'delivered') never change.
 */
class StockReport
{
    use BuildsCharts, BuildsMoneyReports, BuildsMonthlyReport;

    public const TYPES = [
        'overview'  => 'Quick summary',
        'monthly'   => 'Month by month',
        'on_hand'   => 'Stock right now',
        'flow'      => 'Stock in and out',
        'movements' => 'Stock history',
        'receipts'  => 'Supplier deliveries',
        'expenses'  => 'Money spent and lost',
        'sales'     => 'Sales and profit',
        'prices'    => 'Price changes',
    ];

    /** What the monthly report can count. */
    public const METRICS = [
        'delivered' => 'Items sent to customers',
        'received'  => 'Items received from suppliers',
        'units_in'  => 'All items added',
        'units_out' => 'All items taken out',
        'closing'   => 'Stock left at month end',
        'purchases' => 'Money spent on stock',
        'sales'     => 'Sales (before VAT)',
        'profit'    => 'Profit (sales minus cost)',
        'losses'    => 'Money lost on damaged or lost stock',
    ];

    public const MONEY_METRICS = ['purchases', 'sales', 'profit', 'losses'];

    /** Entirely about money: only for users with amounts.view. */
    public const MONEY = ['expenses', 'sales', 'prices'];

    /** Reports that are limited to a date range. "Stock right now" is always as of now. */
    public const DATED = ['overview', 'monthly', 'flow', 'movements', 'receipts', 'expenses', 'sales', 'prices'];

    // Keep these exact words: the screen colours and the Excel colours depend on them.
    private const STATUS = ['out' => 'Out of stock', 'low' => 'Low stock', 'ok' => 'In stock'];

    /** @param array $f  cleaned filters, see StockReportController::filters() */
    public function build(array $f, bool $showAmounts): array
    {
        // Second line of defence: the controller never lets these through without permission.
        abort_if(! $showAmounts && (
            in_array($f['report'], self::MONEY, true)
            || ($f['report'] === 'monthly' && in_array($f['metric'], self::MONEY_METRICS, true))
        ), 403);

        return match ($f['report']) {
            'overview'  => $this->overview($f, $showAmounts),
            'monthly'   => $this->monthly($f),
            'expenses'  => $this->expenses($f),
            'sales'     => $this->sales($f),
            'prices'    => $this->prices($f),
            'on_hand'   => $this->onHand($f, $showAmounts),
            'flow'      => $this->flow($f),
            'movements' => $this->movements($f),
            'receipts'  => $this->receipts($f),
        };
    }

    /* ------------------------------ Reports ------------------------------ */

    /** Headline numbers and graphs; the table is the same data per day / week / month. */
    private function overview(array $f, bool $showAmounts): array
    {
        $variants = $this->variants($f)->get()->toBase();
        [$in, $out] = $this->unitsInOut($f);

        $series = [['units_in', 'Units in', $in, 'qty'], ['units_out', 'Units out', $out, 'qty']];

        // Tile labels are looked up by name by the page headline (Stock.jsx): do not rename them.
        $tiles  = [
            $this->tile('Units in stock now', $variants->sum(fn ($v) => (int) $v->stock)),
            $this->tile('Sizes needing restock', $variants->filter(fn ($v) => $v->stock_status !== 'ok')->count()),
            $this->tile('Units in', $in->sum('qty')),
            $this->tile('Units out', $out->sum('qty')),
        ];
        $charts = [$this->columnsChart('Stock flow', $f, false, $series)];
        $money  = [];

        if ($showAmounts) {
            $purchases = $this->purchaseLines($f);
            $losses    = $this->lossLines($f);
            $sales     = $this->saleLines($f);
            $priced    = $sales->whereNotNull('cost');
            $value     = fn ($v) => (float) $v->buying_price * (int) $v->stock;

            $money = [
                ['purchases', 'Purchases', $purchases, 'amount'],
                ['sales', 'Sales (before VAT)', $sales, 'sales'],
                ['losses', 'Losses', $losses, 'amount'],
            ];

            array_push(
                $tiles,
                $this->tile('Stock value now', $variants->sum($value), true,
                    ($n = $variants->whereNull('buying_price')->count()) ? "{$n} size(s) have no buying price" : null),
                $this->tile('Purchases', $purchases->sum('amount'), true, $this->unpriced($purchases)),
                $this->tile('Losses', $losses->sum('amount'), true, $this->unpriced($losses)),
                $this->tile('Sales (ex VAT)', $sales->sum('sales'), true),
                $this->tile('Gross profit', $priced->sum('sales') - $priced->sum('cost'), true, $this->unpriced($sales, 'cost')),
            );

            $charts[] = $this->columnsChart('Purchases and sales', $f, true, array_slice($money, 0, 2));
            $charts[] = $this->barsChart('Stock value by category', $this->sumBy(
                $variants->map(fn ($v) => ['category' => $this->describe($v)['category'], 'value' => $value($v)]),
                'category', 'value',
            ), true);
        } else {
            $charts[] = $this->barsChart('Units in stock by category', $this->unitsByCategory($variants));
        }

        $charts[] = $this->barsChart('Current stock: top items', $this->sumBy(
            $variants->map(fn ($v) => ['name' => $this->name($this->describe($v)), 'stock' => (int) $v->stock]),
            'name', 'stock',
        ));

        // The table: one row per period.
        $all     = [...$series, ...$money];
        $perTime = $this->columnsChart('', $f, false, $all);

        $columns = [$this->col('label', 'Period starts')];
        foreach ($all as [$key, $label]) {
            $columns[] = $this->col($key, $label, true, ! str_starts_with($key, 'units_'));
        }

        return $this->result($columns, collect($perTime['data']), array_column($all, 0))
            + ['tiles' => $tiles, 'charts' => $charts];
    }

    /** [units that came in, units that went out], each line ['at', 'qty', 'type', 'variant_id']. */
    private function unitsInOut(array $f): array
    {
        $lines = StockMovement::query()
            ->whereBetween('created_at', $this->range($f))
            ->where('quantity', '!=', 0)
            ->when($this->hasItemFilter($f), fn ($q) => $q->whereIn('item_variant_id', $this->variantIds($f)))
            ->get(['item_variant_id', 'type', 'quantity', 'created_at'])
            ->toBase()
            ->map(fn (StockMovement $m) => [
                'at'         => $m->created_at,
                'qty'        => abs((int) $m->quantity),
                'in'         => $m->quantity > 0,
                'type'       => $m->type,
                'variant_id' => $m->item_variant_id,
            ]);

        return [$lines->where('in', true)->values(), $lines->where('in', false)->values()];
    }

    private function unitsByCategory(Collection $variants): Collection
    {
        return $this->sumBy(
            $variants->map(fn ($v) => ['category' => $this->describe($v)['category'], 'stock' => (int) $v->stock]),
            'category', 'stock',
        );
    }

    /** What is in the warehouse right now. */
    private function onHand(array $f, bool $showAmounts): array
    {
        $rows = $this->variants($f)
            ->when($f['status'] === 'out', fn ($q) => $q->outOfStock())
            ->when($f['status'] === 'restock', fn ($q) => $q->needsRestock())
            ->get()
            ->map(function (ItemVariant $v) use ($showAmounts) {
                $row = $this->describe($v) + [
                    'stock'         => (int) $v->stock,
                    'reorder_point' => $v->reorder_point,
                    'status'        => self::STATUS[$v->stock_status],
                ];

                if ($showAmounts) {
                    $price = $v->buying_price !== null ? (float) $v->buying_price : null;

                    $row['buying_price'] = $price;
                    $row['stock_value']  = $price !== null ? round($price * (int) $v->stock, 2) : null;
                }

                return $row;
            });

        $columns = [
            ...$this->itemColumns(),
            $this->col('stock', 'Stock', true),
            $this->col('reorder_point', 'Buy more at', true),
            $this->col('status', 'Status'),
        ];

        $sum = ['stock'];

        // PERMISSION: prices only exist in the data for users with amounts.view.
        if ($showAmounts) {
            $columns[] = $this->col('buying_price', 'Buying price', true, true);
            $columns[] = $this->col('stock_value', 'Value of stock', true, true);
            $sum[]     = 'stock_value';
        }

        $rows   = $rows->toBase();
        $counts = $rows->countBy('status');

        // Same labels as the Excel summary, so nothing is shown twice there.
        $tiles = [
            $this->tile('Units in stock now', $rows->sum('stock')),
            $this->tile('Sizes in list', $rows->count()),
            $this->tile('Out of stock', $counts[self::STATUS['out']] ?? 0),
            $this->tile('Low stock', $counts[self::STATUS['low']] ?? 0),
        ];

        if ($showAmounts) {
            $tiles[] = $this->tile('Value of stock', $rows->sum('stock_value'), true,
                ($n = $rows->whereNull('buying_price')->count()) ? "{$n} size(s) have no buying price" : null);
        }

        return $this->result($columns, $this->sortByName($rows), $sum) + [
            'tiles'  => $tiles,
            'charts' => [
                $this->barsChart('Units in stock by category', $this->sumBy($rows, 'category', 'stock')),
                $this->barsChart('Sizes by stock status', collect(self::STATUS)->map(
                    fn ($label) => ['label' => $label, 'value' => $counts[$label] ?? 0]
                )),
            ],
        ];
    }

    /**
     * Per item: stock at start + everything that came in - everything that went out = stock at end.
     * The end figure is worked backwards from today's stock, using the ledger.
     */
    private function flow(array $f): array
    {
        [$start, $end] = $this->range($f);

        // Net change AFTER the period, per variant.
        $after = StockMovement::query()
            ->toBase()
            ->where('created_at', '>', $end)
            ->groupBy('item_variant_id')
            ->selectRaw('item_variant_id, SUM(quantity) as net')
            ->pluck('net', 'item_variant_id');

        // Everything INSIDE the period, per variant and type.
        $during = StockMovement::query()
            ->toBase()
            ->whereBetween('created_at', [$start, $end])
            ->groupBy('item_variant_id', 'type')
            ->selectRaw(
                'item_variant_id, type, SUM(quantity) as net, SUM(written_off) as written_off, '
                . 'SUM(CASE WHEN quantity > 0 THEN quantity ELSE 0 END) as added, '
                . 'SUM(CASE WHEN quantity < 0 THEN -quantity ELSE 0 END) as removed'
            )
            ->get()
            ->groupBy('item_variant_id');

        $rows = $this->variants($f)
            ->get()
            ->map(function (ItemVariant $v) use ($after, $during) {
                $types = $during->get($v->id, collect())->keyBy('type');
                $net   = fn (string $type) => (int) ($types->get($type)->net ?? 0);

                $closing = (int) $v->stock - (int) ($after[$v->id] ?? 0);
                $opening = $closing - (int) $types->sum('net');

                return $this->describe($v) + [
                    'opening'     => $opening,
                    'new_stock'   => $net(StockMovement::TYPE_OPENING),
                    'stock_in'    => $net(StockMovement::TYPE_STOCK_IN),
                    'returned'    => $net(StockMovement::TYPE_RETURN),
                    'adjust_in'   => (int) ($types->get(StockMovement::TYPE_ADJUSTMENT)->added ?? 0),
                    'delivered'   => -$net(StockMovement::TYPE_DELIVERY),
                    'stock_out'   => -$net(StockMovement::TYPE_STOCK_OUT),
                    'adjust_out'  => (int) ($types->get(StockMovement::TYPE_ADJUSTMENT)->removed ?? 0),
                    'closing'     => $closing,
                    // Info only: these units never went back on the shelf, so they are not in the balance.
                    'written_off' => (int) $types->sum('written_off'),
                    'current'     => (int) $v->stock,
                    'has_activity' => $types->isNotEmpty(),
                ];
            })
            ->when($f['activity'] === 'moved', fn (Collection $c) => $c->where('has_activity', true))
            ->map(fn (array $row) => collect($row)->except('has_activity')->all());

        $numbers = [
            'opening'     => 'Stock at start',
            'new_stock'   => 'First-time stock',
            'stock_in'    => 'Received',
            'returned'    => 'Returned by customers',
            'adjust_in'   => 'Corrected up',
            'delivered'   => 'Sent to customers',
            'stock_out'   => 'Taken out',
            'adjust_out'  => 'Corrected down',
            'closing'     => 'Stock at end',
            'written_off' => 'Returned and thrown away',
            'current'     => 'Stock today',
        ];

        $columns = $this->itemColumns();
        foreach ($numbers as $key => $label) {
            $columns[] = $this->col($key, $label, true);
        }

        $rows       = $rows->toBase();
        [$in, $out] = $this->unitsInOut($f);

        $topDelivered = $rows->where('delivered', '>', 0)->sortByDesc('delivered')->take(10)
            ->map(fn ($r) => ['label' => $this->name($r), 'value' => $r['delivered']]);

        $added   = $rows->sum(fn ($r) => $r['new_stock'] + $r['stock_in'] + $r['returned'] + $r['adjust_in']);
        $removed = $rows->sum(fn ($r) => $r['delivered'] + $r['stock_out'] + $r['adjust_out']);

        return $this->result($columns, $this->sortByName($rows), array_keys($numbers)) + [
            'tiles'  => [
                $this->tile('Stock at start', $rows->sum('opening')),
                $this->tile('Added', $added),
                $this->tile('Removed', $removed),
                $this->tile('Stock at end', $rows->sum('closing')),
            ],
            'charts' => [
                $this->columnsChart('Stock flow', $f, false, [
                    ['units_in', 'Units in', $in, 'qty'],
                    ['units_out', 'Units out', $out, 'qty'],
                ]),
                $this->barsChart('Most delivered items', $topDelivered),
            ],
        ];
    }

    /** The stock ledger, line by line, oldest first. */
    private function movements(array $f): array
    {
        $rows = StockMovement::with(['variant.brand.item.category', 'user:id,name'])
            ->whereBetween('created_at', $this->range($f))
            ->when($f['type'] !== '', fn ($q) => $q->where('type', $f['type']))
            ->when($this->hasItemFilter($f), fn ($q) => $q->whereIn('item_variant_id', $this->variantIds($f)))
            ->orderBy('created_at')
            ->orderBy('id')
            ->get()
            ->map(fn (StockMovement $m) => [
                'date' => $m->created_at?->format('Y-m-d H:i'),
            ] + $this->describe($m->variant) + [
                'type'         => StockMovement::TYPES[$m->type] ?? $m->type,
                'quantity'     => (int) $m->quantity,
                'written_off'  => (int) $m->written_off,
                'stock_before' => (int) $m->stock_before,
                'stock_after'  => (int) $m->stock_after,
                'reference'    => $m->reference,
                'reason'       => $this->reasonLabel($m->reason),
                'note'         => $m->note,
                'by'           => $m->user?->name,
            ]);

        return $this->result([
            $this->col('date', 'Date'),
            ...$this->itemColumns(),
            $this->col('type', 'Type'),
            $this->col('quantity', 'Quantity', true),
            $this->col('written_off', 'Written off', true),
            $this->col('stock_before', 'Before', true),
            $this->col('stock_after', 'After', true),
            $this->col('reference', 'Reference'),
            $this->col('reason', 'Reason'),
            $this->col('note', 'Note'),
            $this->col('by', 'By'),
        ], $rows, ['quantity', 'written_off']) + $this->movementExtras($f, $rows->toBase());
    }

    /** Stat cards and graphs for the stock history, built only from the rows shown in the table. */
    private function movementExtras(array $f, Collection $rows): array
    {
        $lines = $rows
            ->map(fn ($r) => [
                'at'  => CarbonImmutable::parse($r['date']),
                'qty' => abs($r['quantity']),
                'in'  => $r['quantity'] > 0,
            ])
            ->filter(fn ($l) => $l['qty'] > 0);

        $in  = $lines->where('in', true)->values();
        $out = $lines->where('in', false)->values();

        return [
            'tiles' => [
                $this->tile('Stock changes', $rows->count()),
                $this->tile('Units added', $in->sum('qty')),
                $this->tile('Units removed', $out->sum('qty')),
                $this->tile('Items affected', $rows->unique(fn ($r) => $this->name($r))->count()),
            ],
            'charts' => [
                $this->columnsChart('Units added and removed', $f, false, [
                    ['units_in', 'Units added', $in, 'qty'],
                    ['units_out', 'Units removed', $out, 'qty'],
                ]),
                $this->barsChart('Units moved by type', $this->sumBy(
                    $rows->map(fn ($r) => ['type' => $r['type'], 'units' => abs($r['quantity']) + $r['written_off']]),
                    'type', 'units',
                )),
                $this->barsChart('Most changed items', $this->sumBy(
                    $rows->map(fn ($r) => ['name' => $this->name($r), 'units' => abs($r['quantity']) + $r['written_off']]),
                    'name', 'units',
                )),
            ],
        ];
    }

    /** Supplier deliveries into the warehouse (Stock in), by received date. */
    private function receipts(array $f): array
    {
        $rows = StockReceiptItem::with(['receipt.user:id,name', 'variant.brand.item.category'])
            ->whereHas('receipt', fn ($r) => $r
                ->whereDate('received_at', '>=', $f['from'])
                ->whereDate('received_at', '<=', $f['to']))
            ->when($this->hasItemFilter($f), fn ($q) => $q->whereIn('item_variant_id', $this->variantIds($f)))
            ->get()
            ->sortBy([
                fn ($a, $b) => $a->receipt->received_at <=> $b->receipt->received_at,
                fn ($a, $b) => $a->id <=> $b->id,
            ])
            ->map(fn (StockReceiptItem $i) => [
                'date'      => $i->receipt->received_at?->format('Y-m-d'),
                'receipt'   => "#{$i->stock_receipt_id}",
                'supplier'  => $i->receipt->supplier,
                'reference' => $i->receipt->reference,
            ] + $this->describe($i->variant) + [
                'quantity' => (int) $i->quantity,
                'by'       => $i->receipt->user?->name,
            ]);

        return $this->result([
            $this->col('date', 'Received'),
            $this->col('receipt', 'Receipt'),
            $this->col('supplier', 'Supplier'),
            $this->col('reference', 'Reference'),
            ...$this->itemColumns(),
            $this->col('quantity', 'Quantity', true),
            $this->col('by', 'Received by'),
        ], $rows, ['quantity']) + [
            'tiles' => [
                $this->tile('Deliveries received', $rows->toBase()->pluck('receipt')->unique()->count()),
                $this->tile('Units received', $rows->sum('quantity')),
                $this->tile('Suppliers', $rows->toBase()->pluck('supplier')->filter()->unique()->count()),
                $this->tile('Items received', $rows->toBase()->unique(fn ($r) => $this->name($r))->count()),
            ],
            'charts' => [
                $this->columnsChart('Units received', $f, false, [[
                    'quantity', 'Units received',
                    $rows->toBase()->map(fn ($r) => ['at' => CarbonImmutable::parse($r['date']), 'quantity' => $r['quantity']]),
                    'quantity',
                ]]),
                $this->barsChart('Units received by supplier', $this->sumBy(
                    $rows->toBase()->map(fn ($r) => ['supplier' => $r['supplier'] ?: 'No supplier', 'quantity' => $r['quantity']]),
                    'supplier', 'quantity',
                )),
            ],
        ];
    }

    /* ------------------------------ Helpers ------------------------------ */

    /** Variants matching the category and search filters (with demand, for the reorder point). */
    private function variants(array $f): Builder
    {
        return $this->applyItemFilter(
            ItemVariant::query()->withDemand()->with('brand.item.category'),
            $f,
        );
    }

    private function variantIds(array $f): Builder
    {
        return $this->applyItemFilter(ItemVariant::query()->select('item_variants.id'), $f);
    }

    private function hasItemFilter(array $f): bool
    {
        return $f['search'] !== '' || $f['category'] !== '';
    }

    private function applyItemFilter(Builder $query, array $f): Builder
    {
        return $query
            ->when($f['category'] === 'none', fn ($q) => $q->whereHas(
                'brand.item', fn ($i) => $i->whereNull('item_category_id')
            ))
            ->when(ctype_digit($f['category']), fn ($q) => $q->whereHas(
                'brand.item', fn ($i) => $i->where('item_category_id', (int) $f['category'])
            ))
            ->when($f['search'] !== '', function ($q) use ($f) {
                $like = '%' . addcslashes($f['search'], '%_\\') . '%';

                $q->where(function ($q) use ($like) {
                    $q->where('item_variants.size', 'like', $like)
                        ->orWhereHas('brand', fn ($b) => $b->where('brand_name', 'like', $like)
                            ->orWhereHas('item', fn ($i) => $i->where('item_name', 'like', $like)));
                });
            });
    }

    /** Whole days, in the app's timezone. */
    private function range(array $f): array
    {
        return [
            CarbonImmutable::parse($f['from'])->startOfDay(),
            CarbonImmutable::parse($f['to'])->endOfDay(),
        ];
    }

    private function describe(?ItemVariant $v): array
    {
        return [
            'category' => $v?->brand?->item?->category?->category_name ?? 'Uncategorized',
            'item'     => $v?->brand?->item?->item_name ?? '(deleted item)',
            'brand'    => $v?->brand?->brand_name ?? '',
            'size'     => $v?->size ?? '',
            'unit'     => $v?->unit_of_measure ?? '',
        ];
    }

    private function itemColumns(): array
    {
        return [
            $this->col('category', 'Category'),
            $this->col('item', 'Item'),
            $this->col('brand', 'Brand'),
            $this->col('size', 'Size'),
            $this->col('unit', 'Unit'),
        ];
    }

    private function col(string $key, string $label, bool $num = false, bool $money = false): array
    {
        return compact('key', 'label', 'num', 'money');
    }

    private function sortByName(Collection $rows): Collection
    {
        return $rows->sortBy(
            fn ($r) => "{$r['item']} {$r['brand']} {$r['size']} {$r['unit']}",
            SORT_NATURAL | SORT_FLAG_CASE,
        );
    }

    private function reasonLabel(?string $reason): ?string
    {
        if (! $reason) {
            return null;
        }

        return (StockMovement::ADJUST_REASONS_OUT + StockMovement::ADJUST_REASONS_IN)[$reason] ?? $reason;
    }

    private function result(array $columns, Collection $rows, array $sum): array
    {
        $totals = [];
        foreach ($sum as $key) {
            $totals[$key] = round($rows->sum($key), 2);
        }

        // tiles / charts: a report adds its own with `+ [...]`, so no defaults here.
        return ['columns' => $columns, 'rows' => $rows->values()->all(), 'totals' => $totals];
    }
}