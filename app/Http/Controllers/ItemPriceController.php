<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Concerns\ResolvesPerPage;
use App\Models\ActivityLog;
use App\Models\Item;
use App\Models\ItemPriceHistory;
use App\Models\ItemVariant;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;

/**
 * Buying-price tracker.
 *
 * PERMISSIONS (ItemPricePolicy):
 *   index, history -> viewAny (price.view)
 *   update         -> update  (price.edit)
 */
class ItemPriceController extends Controller
{
    use ResolvesPerPage;

    public function index(Request $request)
    {
        Gate::authorize('viewAny', ItemPriceHistory::class);

        $search  = trim($request->string('search')->toString());
        $show    = $request->string('show')->toString() === 'missing' ? 'missing' : 'all';
        $perPage = $this->perPage($request);

        $variants = ItemVariant::with('brand.item')
            ->select('item_variants.*')
            ->addSelect([
                // When the active price started.
                'price_since' => ItemPriceHistory::select('started_at')
                    ->whereColumn('item_price_histories.item_variant_id', 'item_variants.id')
                    ->whereNull('ended_at')
                    ->latest('id')
                    ->limit(1),
            ])
            ->when($show === 'missing', fn ($q) => $q->whereNull('item_variants.buying_price'))
            ->when($search !== '', function ($q) use ($search) {
                $like = '%' . addcslashes($search, '%_\\') . '%';

                $q->where(function ($q) use ($like) {
                    $q->where('item_variants.size', 'like', $like)
                        ->orWhere('item_variants.unit_of_measure', 'like', $like)
                        ->orWhereHas('brand', function ($b) use ($like) {
                            $b->where('brand_name', 'like', $like)
                                ->orWhereHas('item', fn ($i) => $i->where('item_name', 'like', $like));
                        });
                });
            })
            ->orderBy(
                Item::select('item_name')
                    ->join('item_brands', 'item_brands.item_id', '=', 'items.id')
                    ->whereColumn('item_brands.id', 'item_variants.item_brand_id')
                    ->limit(1)
            )
            ->orderBy('item_variants.id')
            ->paginate($perPage)
            ->withQueryString()
            ->through(fn (ItemVariant $v) => [
                'id'           => $v->id,
                'item_name'    => $v->brand->item->item_name,
                'brand_name'   => $v->brand->brand_name,
                'spec'         => collect([$v->unit_of_measure, $v->size])->filter()->implode(' · ') ?: '—',
                'stock'        => (int) $v->stock,
                'buying_price' => $v->buying_price !== null ? (float) $v->buying_price : null,
                'price_since'  => $v->price_since,
            ]);

        return Inertia::render('Price/Index', [
            'variants' => $variants,
            'filters'  => ['search' => $search, 'show' => $show, 'per_page' => $perPage],
            'counts'   => [
                'all'     => ItemVariant::count(),
                'missing' => ItemVariant::whereNull('buying_price')->count(),
            ],
        ]);
    }

    /** JSON: every price this variant ever had, newest first. */
    public function history(ItemVariant $variant)
    {
        Gate::authorize('viewAny', ItemPriceHistory::class);

        return response()->json(
            $variant->priceHistories()
                ->with('user:id,name')
                ->latest('started_at')
                ->latest('id')
                ->limit(100)
                ->get()
                ->map(fn (ItemPriceHistory $h) => [
                    'id'         => $h->id,
                    'price'      => (float) $h->price,
                    'started_at' => $h->started_at?->toIso8601String(),
                    'ended_at'   => $h->ended_at?->toIso8601String(),
                    'source'     => $h->source,
                    'receipt_id' => $h->stock_receipt_id,
                    'note'       => $h->note,
                    'by'         => $h->user?->name,
                ])
        );
    }

    /** Set a new active buying price by hand. The old price is closed and kept in the history. */
    public function update(Request $request, ItemVariant $variant)
    {
        Gate::authorize('update', ItemPriceHistory::class);

        $validated = $request->validate([
            'price' => 'required|numeric|min:0|max:99999999.99',
            'note'  => 'nullable|string|max:255',
        ]);

        $old   = null;
        $entry = DB::transaction(function () use ($variant, $validated, &$old) {
            $locked = ItemVariant::whereKey($variant->id)->lockForUpdate()->firstOrFail();
            $old    = $locked->buying_price;

            return $locked->setBuyingPrice($validated['price'], ItemPriceHistory::SOURCE_MANUAL, [
                'user_id' => auth()->id(),
                'note'    => $validated['note'] ?? null,
            ]);
        });

        if (! $entry) {
            return back()->withErrors(['price' => 'That is already the current buying price.']);
        }

        $variant->load('brand.item');
        $name = "{$variant->brand->item->item_name} — {$variant->brand->brand_name}";
        $new  = '₱' . number_format((float) $validated['price'], 2);

        ActivityLog::record(
            'price.updated',
            $old === null
                ? "Buying price of “{$name}” set to {$new}"
                : "Buying price of “{$name}” changed from ₱" . number_format((float) $old, 2) . " to {$new}",
            $variant,
            ['old' => $old, 'new' => round((float) $validated['price'], 2), 'note' => $validated['note'] ?? null],
            $name,
        );

        return back();
    }
}