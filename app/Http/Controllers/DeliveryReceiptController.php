<?php

namespace App\Http\Controllers;

use App\Models\Delivery;
use App\Models\DeliveryItem;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;

class DeliveryReceiptController extends Controller
{
    /** PERMISSION: DeliveryPolicy::viewAny (auth.can.view_delivery_receipts) */
    public function index(Request $request)
    {
        Gate::authorize('viewAny', Delivery::class);

        $search  = trim((string) $request->query('search', ''));
        $status  = (string) $request->query('status', '');
        $perPage = in_array((int) $request->query('per_page', 10), [10, 25, 50, 100]) ? (int) $request->query('per_page', 10) : 10;

        $base = Delivery::query()->whereNotNull('dr_series')->where('is_return', false);

        $deliveries = (clone $base)
            ->with(['transaction:id,name,client_id', 'transaction.client:id,client_name', 'deliverer:id,name'])
            ->withSum('items as units', 'quantity')
            ->when($status !== '', fn ($q) => $q->where('status', $status))
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($w) use ($search) {
                    $w->where('dr_number', 'like', "%{$search}%")
                        ->orWhereHas('transaction', fn ($t) => $t
                            ->where('name', 'like', "%{$search}%")
                            ->orWhereHas('client', fn ($c) => $c->where('client_name', 'like', "%{$search}%")));
                });
            })
            ->orderByDesc('dr_series')
            ->paginate($perPage)
            ->withQueryString();

        return Inertia::render('DeliveryReceipt/Index', [
            'deliveries' => $deliveries,
            'filters'    => ['search' => $search, 'status' => $status, 'per_page' => $perPage],
            'hasAny'     => $base->exists(),
            'can'        => [
                'confirm' => $request->user()->can('delivery.record'),
            ],
        ]);
    }

    /** PERMISSION: DeliveryPolicy::print. Only the data is printed, on the pre-printed form. */
    public function print(Delivery $delivery)
    {
        Gate::authorize('print', $delivery);

        abort_unless($delivery->dr_series && ! $delivery->is_return, 404);

        $delivery->load(['transaction.client', 'items.transactionItem.variant']);

        $transaction = $delivery->transaction;
        $client      = $transaction->client;

        $rows = $delivery->items->map(function ($di) {
            $line = $di->transactionItem;

            return [
                'qty'         => (int) $di->quantity,
                'unit'        => mb_strtoupper((string) ($line?->variant?->unit_of_measure ?? '')),
                'description' => mb_strtoupper(
                    collect([$line?->item_name, $line?->brand_name, $line?->variant?->label])
                        ->filter(fn ($v) => $v && $v !== '—')
                        ->implode(' ')
                ),
            ];
        })->values();

        return Inertia::render('DeliveryReceipt/Print', [
            'dr' => [
                'number'  => $delivery->dr_number,
                'status'  => $delivery->status,
                'date'    => $delivery->delivered_at,
                'client'  => $client?->client_name,
                'tin'     => $client?->tin ?? '',         // rename if your clients column is called differently
                'address' => $client?->address,
                'terms'   => $transaction->terms ?? '',   // rename / remove if you have no terms field
                'rows'    => $rows,
                'partial' => $this->isPartial($delivery),
                'layout'  => config('delivery_receipt.layout'),
            ],
        ]);
    }

    /** True when the order still has units left after this DR (voided DRs don't count). */
    private function isPartial(Delivery $delivery): bool
    {
        $lines = $delivery->transaction->items()->get();

        $covered = DeliveryItem::whereIn('transaction_item_id', $lines->pluck('id'))
            ->whereHas('delivery', fn ($d) => $d
                ->where('status', '!=', Delivery::STATUS_CANCELLED)
                ->where('id', '<=', $delivery->id))
            ->selectRaw('transaction_item_id, SUM(quantity) as total')
            ->groupBy('transaction_item_id')
            ->pluck('total', 'transaction_item_id');

        return $lines->contains(fn ($l) => (int) ($covered[$l->id] ?? 0) < (int) $l->quantity);
    }
}