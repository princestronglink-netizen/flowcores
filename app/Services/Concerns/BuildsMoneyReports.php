<?php

namespace App\Services\Concerns;

use App\Models\Delivery;
use App\Models\DeliveryItem;
use App\Models\ItemPriceHistory;
use App\Models\StockMovement;
use App\Models\StockReceiptItem;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;

/**
 * Money side of the reports. Costs come from the BUYING PRICE HISTORY:
 * the price that was active when the stock moved. Entries with no known price
 * get a null amount: they are counted and reported, never treated as zero silently.
 */
trait BuildsMoneyReports
{
    private ?Collection $priceCache = null;

    /** variant_id => price history, oldest first. Loaded once. */
    private function priceBook(): Collection
    {
        return $this->priceCache ??= ItemPriceHistory::orderBy('started_at')
            ->orderBy('id')
            ->get(['id', 'item_variant_id', 'price', 'started_at', 'stock_receipt_id'])
            ->groupBy('item_variant_id');
    }

    private function priceAt(?int $variantId, ?CarbonInterface $at): ?float
    {
        if (! $variantId || ! $at) {
            return null;
        }

        $entry = $this->priceBook()->get($variantId)?->last(fn ($h) => $h->started_at <= $at);

        return $entry ? (float) $entry->price : null;
    }

    /** Stock bought: one line per received item, by received date. */
    private function purchaseLines(array $f): Collection
    {
        return StockReceiptItem::with(['receipt', 'variant.brand.item.category'])
            ->whereHas('receipt', fn ($r) => $r
                ->whereDate('received_at', '>=', $f['from'])
                ->whereDate('received_at', '<=', $f['to']))
            ->when($this->hasItemFilter($f), fn ($q) => $q->whereIn('item_variant_id', $this->variantIds($f)))
            ->get()
            ->toBase()
            ->map(function (StockReceiptItem $i) {
                // The price typed on this receipt, otherwise the price active when it was encoded.
                $typed = $this->priceBook()->get($i->item_variant_id)?->firstWhere('stock_receipt_id', $i->stock_receipt_id);
                $cost  = $typed ? (float) $typed->price : $this->priceAt($i->item_variant_id, $i->receipt->created_at);

                return [
                    'at'        => $i->receipt->received_at,
                    'variant'   => $i->variant,
                    'quantity'  => (int) $i->quantity,
                    'unit_cost' => $cost,
                    'amount'    => $cost === null ? null : round($cost * $i->quantity, 2),
                    'source'    => $i->receipt->supplier ?: 'No supplier',
                ];
            });
    }

    /** Stock lost: written-off returns, stock out, and loss-type adjustments. */
    private function lossLines(array $f): Collection
    {
        return StockMovement::with('variant.brand.item.category')
            ->whereBetween('created_at', $this->range($f))
            ->when($this->hasItemFilter($f), fn ($q) => $q->whereIn('item_variant_id', $this->variantIds($f)))
            ->where(fn ($q) => $q
                ->where('type', StockMovement::TYPE_WRITE_OFF)
                ->orWhere('type', StockMovement::TYPE_STOCK_OUT)
                ->orWhere(fn ($a) => $a
                    ->where('type', StockMovement::TYPE_ADJUSTMENT)
                    ->where('quantity', '<', 0)
                    // A "Miscount" is a correction, not a loss.
                    ->whereIn('reason', ['damaged', 'defective', 'expired', 'lost', 'internal', 'other'])))
            ->get()
            ->toBase()
            ->map(function (StockMovement $m) {
                $qty  = $m->type === StockMovement::TYPE_WRITE_OFF ? (int) $m->written_off : abs((int) $m->quantity);
                $cost = $this->priceAt($m->item_variant_id, $m->created_at);

                return [
                    'at'        => $m->created_at,
                    'variant'   => $m->variant,
                    'quantity'  => $qty,
                    'unit_cost' => $cost,
                    'amount'    => $cost === null ? null : round($cost * $qty, 2),
                    'source'    => $this->reasonLabel($m->reason) ?? StockMovement::TYPES[$m->type],
                ];
            });
    }

    /**
     * Signed deliveries and returns (returns are negative).
     * Sales = unit price + the transaction's markup, WITHOUT VAT.
     */
    private function saleLines(array $f): Collection
    {
        $range = array_map(fn ($d) => $d->toDateTimeString(), $this->range($f));

        return DeliveryItem::with([
                'delivery',
                'transactionItem.transaction',
                'transactionItem.variant.brand.item.category',
            ])
            ->whereHas('delivery', fn ($d) => $d
                ->where('status', Delivery::STATUS_DELIVERED)
                ->whereRaw('COALESCE(confirmed_at, delivered_at) BETWEEN ? AND ?', $range))
            ->when($this->hasItemFilter($f), fn ($q) => $q->whereHas(
                'transactionItem', fn ($t) => $t->whereIn('item_variant_id', $this->variantIds($f))
            ))
            ->get()
            ->toBase()
            ->filter(fn (DeliveryItem $d) => $d->transactionItem?->transaction)
            ->map(function (DeliveryItem $d) {
                $line   = $d->transactionItem;
                $at     = $d->delivery->confirmed_at ?? $d->delivery->delivered_at;
                $qty    = (int) $d->quantity;
                $price  = (float) $line->unit_price * (1 + (float) $line->transaction->markup_percent / 100);
                $cost   = $this->priceAt($line->item_variant_id, $at);

                return [
                    'at'         => $at,
                    'variant_id' => $line->item_variant_id,
                    'variant'    => $line->variant,
                    'quantity'   => $qty,
                    'sales'      => round($price * $qty, 2),
                    'cost'       => $cost === null ? null : round($cost * $qty, 2),
                ];
            })
            ->values();
    }

    /* ------------------------------ Reports ------------------------------ */

    private function expenses(array $f): array
    {
        $purchases = $this->purchaseLines($f);
        $losses    = $this->lossLines($f);

        $all = $purchases->map(fn ($l) => $l + ['kind' => 'Purchase'])
            ->concat($losses->map(fn ($l) => $l + ['kind' => 'Loss']))
            ->sortBy(fn ($l) => $l['at']->format('Y-m-d H:i:s'));

        $rows = $all->map(fn ($l) => [
            'date' => $l['at']->format('Y-m-d'),
            'kind' => $l['kind'],
        ] + $this->describe($l['variant']) + [
            'source'    => $l['source'],
            'quantity'  => $l['quantity'],
            'unit_cost' => $l['unit_cost'],
            'amount'    => $l['amount'],
        ]);

        // No grand total on purpose: a loss is stock that was already bought, so adding both would count it twice.
        return $this->result([
            $this->col('date', 'Date'),
            $this->col('kind', 'Purchase or loss'),
            ...$this->itemColumns(),
            $this->col('source', 'Supplier or reason'),
            $this->col('quantity', 'Quantity', true),
            $this->col('unit_cost', 'Unit cost', true, true),
            $this->col('amount', 'Amount', true, true),
        ], $rows, []) + [
            // Tile labels are looked up by name by the page headline (Stock.jsx): do not rename them.
            'tiles' => [
                $this->tile('Stock purchases', $purchases->sum('amount'), true, $this->unpriced($purchases)),
                $this->tile('Stock losses', $losses->sum('amount'), true, $this->unpriced($losses)),
            ],
            'charts' => [
                $this->columnsChart('Purchases and losses', $f, true, [
                    ['purchases', 'Purchases', $purchases, 'amount'],
                    ['losses', 'Losses', $losses, 'amount'],
                ]),
                $this->barsChart('Purchases by supplier', $this->sumBy($purchases, 'source', 'amount'), true),
                $this->barsChart('Losses by reason', $this->sumBy($losses, 'source', 'amount'), true),
            ],
        ];
    }

    private function sales(array $f): array
    {
        $lines = $this->saleLines($f);

        $rows = $lines->groupBy('variant_id')->map(function (Collection $g) {
            // Profit only compares lines where the cost is known.
            $priced = $g->whereNotNull('cost');
            $sales  = round($priced->sum('sales'), 2);
            $profit = $priced->isEmpty() ? null : round($sales - $priced->sum('cost'), 2);

            return $this->describe($g->first()['variant']) + [
                'quantity' => $g->sum('quantity'),
                'sales'    => round($g->sum('sales'), 2),
                'cost'     => $priced->isEmpty() ? null : round($priced->sum('cost'), 2),
                'profit'   => $profit,
                'margin'   => $profit !== null && $sales != 0 ? round($profit / $sales * 100, 1) : null,
                'no_cost'  => $g->whereNull('cost')->sum('quantity'),
                'current'  => (int) ($g->first()['variant']?->stock ?? 0),
            ];
        });

        $rows = $this->sortByName($rows);
        $top  = $rows->whereNotNull('profit')->sortByDesc('profit')->take(10);

        return $this->result([
            ...$this->itemColumns(),
            $this->col('quantity', 'Items sold', true),
            $this->col('sales', 'Sales (before VAT)', true, true),
            $this->col('cost', 'Cost', true, true),
            $this->col('profit', 'Profit', true, true),
            $this->col('margin', 'Profit %', true),
            $this->col('no_cost', 'Sold without a known cost', true),
            $this->col('current', 'Stock today', true),
        ], $rows, ['quantity', 'sales', 'cost', 'profit', 'no_cost', 'current']) + [
            // Tile labels are looked up by name by the page headline (Stock.jsx): do not rename them.
            'tiles' => [
                $this->tile('Sales (ex VAT)', $lines->sum('sales'), true),
                $this->tile('Cost of goods delivered', $lines->sum('cost'), true),
                $this->tile('Gross profit', $rows->sum('profit'), true, $this->unpriced($lines, 'cost')),
            ],
            'charts' => [
                $this->columnsChart('Sales and cost', $f, true, [
                    ['sales', 'Sales', $lines, 'sales'],
                    ['cost', 'Cost', $lines, 'cost'],
                ]),
                $this->barsChart('Top items by gross profit', $top->map(fn ($r) => [
                    'label' => $this->name($r), 'value' => $r['profit'],
                ]), true),
            ],
        ];
    }

    /** Every buying price change in the period, compared with the price before it. */
    private function prices(array $f): array
    {
        [$start, $end] = $this->range($f);

        $changes = ItemPriceHistory::with(['variant.brand.item.category', 'user:id,name'])
            ->whereBetween('started_at', [$start, $end])
            ->when($this->hasItemFilter($f), fn ($q) => $q->whereIn('item_variant_id', $this->variantIds($f)))
            ->orderBy('started_at')
            ->orderBy('id')
            ->get()
            ->toBase();

        $rows = $changes->map(function (ItemPriceHistory $h) {
            $history = $this->priceBook()->get($h->item_variant_id, collect())->values();
            $index   = $history->search(fn ($x) => $x->id === $h->id);
            $old     = $index > 0 ? (float) $history[$index - 1]->price : null;
            $new     = (float) $h->price;

            return ['date' => $h->started_at->format('Y-m-d H:i')] + $this->describe($h->variant) + [
                'old_price' => $old,
                'new_price' => $new,
                'change'    => $old === null ? null : round($new - $old, 2),
                'change_pct' => $old ? round(($new - $old) / $old * 100, 1) : null,
                'source'    => $h->source === ItemPriceHistory::SOURCE_STOCK_IN ? 'Stock in' : 'Manual',
                'by'        => $h->user?->name,
            ];
        });

        $biggest = $rows->whereNotNull('change_pct')
            ->sortByDesc(fn ($r) => abs($r['change_pct']))
            ->take(10);

        return $this->result([
            $this->col('date', 'Date'),
            ...$this->itemColumns(),
            $this->col('old_price', 'Old price', true, true),
            $this->col('new_price', 'New price', true, true),
            $this->col('change', 'Change', true, true),
            $this->col('change_pct', 'Change %', true),
            $this->col('source', 'Source'),
            $this->col('by', 'By'),
        ], $rows, []) + [
            // Tile labels are looked up by name by the page headline (Stock.jsx): do not rename them.
            'tiles' => [
                $this->tile('Price increases', $rows->where('change', '>', 0)->count()),
                $this->tile('Price decreases', $rows->where('change', '<', 0)->count()),
                $this->tile('First-time prices', $rows->whereNull('old_price')->count()),
            ],
            'charts' => [
                $this->barsChart('Biggest price changes (%)', $biggest->map(fn ($r) => [
                    'label' => $this->name($r) . ' · ' . substr($r['date'], 0, 10),
                    'value' => $r['change_pct'],
                ]), false, '%'),
            ],
        ];
    }
}