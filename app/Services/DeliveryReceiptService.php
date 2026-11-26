<?php

namespace App\Services;

use App\Models\Delivery;
use App\Models\Transaction;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/**
 * Delivery flow:
 *   issue()   -> creates a DR with the next series number. NO stock is deducted.
 *   confirm() -> signed copy uploaded: stock is deducted, units count as delivered.
 *   cancel()  -> voids a DR that is still pending. Its number is kept (never reused).
 *
 * Only one open (pending) DR is allowed per transaction.
 */
class DeliveryReceiptService
{
    public function issue(Transaction $transaction, array $items, int $userId, ?string $note = null, ?string $token = null): Delivery
    {
        return DB::transaction(function () use ($transaction, $items, $userId, $note, $token) {
            // Double click / retry: hand back the first DR.
            if ($token && ($existing = Delivery::where('request_token', $token)->first())) {
                return $existing;
            }

            // Serialize DRs of the same transaction so two people can't put the same units on two DRs.
            Transaction::whereKey($transaction->id)->lockForUpdate()->first();

            // NEW: only one open DR per transaction. Confirm or void it before creating another.
            $open = Delivery::where('transaction_id', $transaction->id)
                ->whereNotNull('dr_series')
                ->where('is_return', false)
                ->where('status', Delivery::STATUS_PENDING)
                ->first();

            if ($open) {
                throw new RuntimeException(
                    "DR {$open->dr_number} is still waiting for its signed copy. Confirm or void it before creating a new DR."
                );
            }

            $lines = $transaction->items()
                ->with('variant')
                ->withSum(['deliveryItems as delivered_quantity' => fn ($q) => $q->confirmed()], 'quantity')
                ->withSum(['deliveryItems as pending_quantity' => fn ($q) => $q->pendingDr()], 'quantity')
                ->get()
                ->keyBy('id');

            $perLine = [];
            foreach ($items as $row) {
                $qty = (int) ($row['quantity'] ?? 0);
                if ($qty > 0) {
                    $id = (int) $row['transaction_item_id'];
                    $perLine[$id] = ($perLine[$id] ?? 0) + $qty;
                }
            }

            if (count($perLine) === 0) {
                throw new RuntimeException('Enter a quantity for at least one item.');
            }

            $max = (int) config('delivery_receipt.max_lines', 15);
            if (count($perLine) > $max) {
                throw new RuntimeException("A DR holds at most {$max} items. Put the rest on another DR.");
            }

            $needByVariant = [];
            foreach ($perLine as $id => $qty) {
                $line = $lines->get($id);
                if (! $line) {
                    throw new RuntimeException('One of the items is not on this transaction.');
                }

                $open = max(0, (int) $line->quantity - (int) $line->delivered_quantity - (int) $line->pending_quantity);
                if ($qty > $open) {
                    throw new RuntimeException("{$line->item_name}: only {$open} left to put on a DR.");
                }

                if ($line->item_variant_id) {
                    $needByVariant[$line->item_variant_id] = ($needByVariant[$line->item_variant_id] ?? 0) + $qty;
                }
            }

            // Stock is only checked here, not deducted. It is deducted when the signed DR comes back.
            foreach ($lines as $line) {
                $need = $needByVariant[$line->item_variant_id] ?? 0;
                if ($need > 0 && $line->variant && $line->variant->stock !== null && $need > (int) $line->variant->stock) {
                    throw new RuntimeException("{$line->item_name}: only {$line->variant->stock} in stock.");
                }
            }

            $series = $this->nextSeries();

            $delivery = Delivery::create([
                'transaction_id' => $transaction->id,
                'delivered_by'   => $userId,
                'delivered_at'   => now(),
                'note'           => $note,
                'dr_number'      => (string) $series,
                'dr_series'      => $series,
                'is_return'      => false,
                'status'         => Delivery::STATUS_PENDING,
                'request_token'  => $token,
            ]);

            foreach ($perLine as $id => $qty) {
                $delivery->items()->create([
                    'transaction_item_id'  => $id,
                    'quantity'             => $qty,
                    'written_off_quantity' => 0,
                ]);
            }

            return $delivery;
        });
    }

    /** The controller has already stored the signed file. */
    public function confirm(Delivery $delivery, string $path, string $originalName, int $userId): Delivery
    {
        return DB::transaction(function () use ($delivery, $path, $originalName, $userId) {
            $d = Delivery::whereKey($delivery->id)->lockForUpdate()->firstOrFail();

            if ($d->status !== Delivery::STATUS_PENDING) {
                throw new RuntimeException('This DR is not waiting for its signed copy.');
            }

            $transaction = $d->transaction;

            if (! method_exists($transaction, 'deductStockForDelivery')) {
                throw new \LogicException('Add Transaction::deductStockForDelivery(Delivery $delivery): see APPLY_THESE_EDITS.md.');
            }

            // Throws (InsufficientStockException) when stock is short: nothing is saved.
            $transaction->deductStockForDelivery($d);

            $d->update([
                'status'       => Delivery::STATUS_DELIVERED,
                'dr_file_path' => $path,
                'dr_file_name' => $originalName,
                'delivered_at' => now(),
                'confirmed_at' => now(),
                'confirmed_by' => $userId,
            ]);

            return $d;
        });
    }

    public function cancel(Delivery $delivery): Delivery
    {
        return DB::transaction(function () use ($delivery) {
            $d = Delivery::whereKey($delivery->id)->lockForUpdate()->firstOrFail();

            if ($d->status !== Delivery::STATUS_PENDING) {
                throw new RuntimeException('Only a DR that is not signed yet can be cancelled.');
            }

            $d->update(['status' => Delivery::STATUS_CANCELLED, 'cancelled_at' => now()]);

            return $d;
        });
    }

    /** Next DR number. Call inside a DB transaction. Cancelled DRs keep their number. */
    public function nextSeries(): int
    {
        $start = (int) config('delivery_receipt.series_start');
        $end   = (int) config('delivery_receipt.series_end');

        $row = DB::table('dr_counters')->lockForUpdate()->first();

        if (! $row) {
            $next = $start;
            DB::table('dr_counters')->insert(['last_number' => $next, 'created_at' => now(), 'updated_at' => now()]);
        } else {
            $next = max((int) $row->last_number + 1, $start);
            DB::table('dr_counters')->where('id', $row->id)->update(['last_number' => $next, 'updated_at' => now()]);
        }

        if ($end > 0 && $next > $end) {
            throw new RuntimeException("The DR booklet range is used up (last number {$end}). Set the new range in config/delivery_receipt.php.");
        }

        return $next;
    }
}