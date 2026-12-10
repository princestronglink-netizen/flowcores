<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\ItemPriceHistory;
use App\Models\ItemVariant;
use App\Models\StockMovement;
use App\Models\StockReceipt;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use App\Services\Notifier;
use Inertia\Inertia;

/**
 * PERMISSIONS (StockMovementPolicy):
 *   index        -> stockIn (stock.in)
 *   store        -> stockIn (stock.in)
 */
class StockInController extends Controller
{
    public function index()
    {
        Gate::authorize('stockIn', StockMovement::class);

        return Inertia::render('Stock/In', [
            'variants' => $this->variantOptions(),
            'receipts' => StockReceipt::with(['items.variant.brand.item', 'user:id,name'])
                ->latest('received_at')
                ->latest('id')
                ->limit(10)
                ->get(),
        ]);
    }

    /** Receive stock: one receipt, many lines. All or nothing, every line goes to the ledger. */
    public function store(Request $request)
    {
        Gate::authorize('stockIn', StockMovement::class);

        $validated = $request->validate([
            'supplier'                => 'nullable|string|max:120',
            'reference'               => 'nullable|string|max:120',
            'received_at'             => 'required|date|before_or_equal:today',
            'note'                    => 'nullable|string|max:255',
            'items'                   => 'required|array|min:1',
            'items.*.item_variant_id' => 'required|integer|exists:item_variants,id',
            'items.*.quantity'        => 'required|integer|min:1|max:1000000',
            'items.*.buying_price'    => 'nullable|numeric|min:0|max:99999999.99',
        ]);

        // Same variant twice? Merge quantities. The last price typed (if any) wins.
        $lines = collect($validated['items'])
            ->groupBy('item_variant_id')
            ->map(fn ($rows) => [
                'quantity'     => (int) $rows->sum('quantity'),
                'buying_price' => $rows->pluck('buying_price')->filter(fn ($p) => $p !== null && $p !== '')->last(),
            ]);

        $receipt = DB::transaction(function () use ($validated, $lines) {
            $receipt = StockReceipt::create([
                'supplier'    => $validated['supplier'] ?? null,
                'reference'   => $validated['reference'] ?? null,
                'received_at' => $validated['received_at'],
                'note'        => $validated['note'] ?? null,
                'received_by' => auth()->id(),
            ]);

            $variants = ItemVariant::whereIn('id', $lines->keys())->orderBy('id')->lockForUpdate()->get()->keyBy('id');

            $label = collect(["Receipt #{$receipt->id}", $receipt->supplier, $receipt->reference])->filter()->implode(' · ');

            foreach ($lines as $variantId => $line) {
                $variant = $variants[$variantId];

                $receipt->items()->create(['item_variant_id' => $variantId, 'quantity' => $line['quantity']]);

                $variant->applyStock($line['quantity'], StockMovement::TYPE_STOCK_IN, [
                    'user_id'   => auth()->id(),
                    'reference' => $label,
                    'note'      => $receipt->note,
                ]);

                // A price was typed: it becomes the active buying price (the old one goes to history).
                // Same price as now, or left blank = nothing changes.
                if ($line['buying_price'] !== null) {
                    $variant->setBuyingPrice($line['buying_price'], ItemPriceHistory::SOURCE_STOCK_IN, [
                        'user_id'          => auth()->id(),
                        'stock_receipt_id' => $receipt->id,
                        'note'             => $label,
                    ]);
                }
            }

            return $receipt;
        });

        $units = $lines->sum('quantity');

        ActivityLog::record(
            'stock.in',
            "Received stock: {$units} unit(s) across {$lines->count()} item(s) (Receipt #{$receipt->id})",
            $receipt,
            [
                'supplier'  => $receipt->supplier,
                'reference' => $receipt->reference,
                'lines'     => $lines->all(), // variant_id => [quantity, buying_price]
            ],
            "Receipt #{$receipt->id}",
        );

        Notifier::stockIn($receipt->id, (int) $units, $lines->count());

        return back()->with('stock', "Receipt #{$receipt->id} saved: {$units} unit(s) added across {$lines->count()} item(s).");
    }

    /** Flat list for the picker: "Disinfectant Spray — Lysol (Crisp Berry · can · 340g)". */
    private function variantOptions()
    {
        return ItemVariant::with('brand.item')
            ->get()
            ->map(fn (ItemVariant $v) => [
                'id'           => $v->id,
                'label'        => $v->brand->item->item_name . ' — ' . $v->brand->brand_name
                                . ' (' . collect([$v->variation, $v->unit_of_measure, $v->size])->filter()->implode(' · ') . ')',
                'stock'        => (int) $v->stock,
                'status'       => $v->stock_status ?? ($v->stock > 0 ? 'ok' : 'out'),
                'buying_price' => $v->buying_price !== null ? (float) $v->buying_price : null,
            ])
            ->sortBy('label', SORT_NATURAL | SORT_FLAG_CASE)
            ->values();
    }
}