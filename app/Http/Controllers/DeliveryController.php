<?php

namespace App\Http\Controllers;

use App\Exceptions\InsufficientStockException;
use App\Models\ActivityLog;
use App\Models\Delivery;
use App\Models\Transaction;
use App\Services\DeliveryReceiptService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use App\Services\Notifier;

class DeliveryController extends Controller
{
    public function __construct(private DeliveryReceiptService $drs)
    {
    }

    private function rules(): array
    {
        return [
            'note'                        => 'nullable|string|max:255',
            'request_token'               => 'nullable|string|max:64',
            'items'                       => 'required|array|min:1',
            'items.*.transaction_item_id' => 'required|integer',
            'items.*.quantity'            => 'required|integer|min:0',
        ];
    }

    private function returnRules(): array
    {
        return $this->rules() + [
            'items.*.written_off' => 'nullable|integer|min:0',
            'items.*.reason'      => 'nullable|string|in:' . implode(',', array_keys(Delivery::RETURN_REASONS)),
            'items.*.replace'     => 'nullable|boolean',
        ];
    }

    /** [ordered, delivered] across all lines. Only confirmed DRs (and returns) count as delivered. */
    private function totals(Transaction $transaction): array
    {
        $lines = $transaction->items()
            ->withSum(['deliveryItems as delivered_quantity' => fn ($q) => $q->confirmed()], 'quantity')
            ->get();

        return [
            (int) $lines->sum('quantity'),
            (int) $lines->sum(fn ($l) => (int) $l->delivered_quantity),
        ];
    }

    /** Create a DR for the units that will go out. Stock is NOT deducted here. */
    public function store(Request $request, Transaction $transaction)
    {
        if (Gate::denies('recordDelivery', $transaction)) {
            return back()->withErrors(['items' => "You don't have permission to record deliveries in this stage."]);
        }

        $validated = $request->validate($this->rules());

        try {
            $delivery = $this->drs->issue(
                $transaction,
                $validated['items'],
                auth()->id(),
                $validated['note'] ?? null,
                $validated['request_token'] ?? null,
            );
        } catch (\RuntimeException $e) {
            return back()->withErrors(['items' => $e->getMessage()]);
        }

        $units = (int) $delivery->items()->sum('quantity');

        if ($delivery->wasRecentlyCreated) {
            ActivityLog::record(
                'delivery.dr_issued',
                "Created DR {$delivery->dr_number} for “{$transaction->name}”",
                $transaction,
                ['delivery_id' => $delivery->id, 'dr_number' => $delivery->dr_number, 'units' => $units, 'note' => $delivery->note],
                $transaction->name,
            );

            Notifier::drIssued($delivery);
        }

        return back()->with('stock', "DR {$delivery->dr_number} created for {$units} units. Print it from the card. Stock is deducted when you confirm the delivery.");
    }

    /** Confirm the DR: deduct stock and mark it delivered. The signed copy is uploaded later. */
    public function confirm(Delivery $delivery)
    {
        if (Gate::denies('confirm', $delivery)) {
            return back()->withErrors(['items' => "You don't have permission to record deliveries."]);
        }

        $transaction = $delivery->transaction;

        try {
            $this->drs->confirm($delivery, auth()->id());
        } catch (InsufficientStockException $e) {
            return back()->withErrors(['items' => 'Not confirmed. ' . $e->getMessage()]);
        } catch (\RuntimeException $e) {
            return back()->withErrors(['items' => $e->getMessage()]);
        }

        ActivityLog::record(
            'delivery.recorded',
            "Confirmed delivery for “{$transaction->name}” (DR {$delivery->dr_number})",
            $transaction,
            ['delivery_id' => $delivery->id, 'dr_number' => $delivery->dr_number, 'units' => (int) $delivery->items()->sum('quantity')],
            $transaction->name,
        );

        Notifier::deliveryConfirmed($delivery);

        [$ordered, $delivered] = $this->totals($transaction);

        return back()->with('stock', $delivered >= $ordered
            ? "DR {$delivery->dr_number} confirmed. \"{$transaction->name}\" fully delivered ({$delivered}/{$ordered}). Upload the signed DR, then you can move it forward."
            : "DR {$delivery->dr_number} confirmed and stock deducted: {$delivered} of {$ordered} delivered. Upload the signed DR when it comes back.");
    }

    /** Signed DR comes back AFTER the delivery was confirmed: attach (or replace) the file. */
    public function uploadFile(Request $request, Delivery $delivery)
    {
        if (Gate::denies('confirm', $delivery)) {
            return back()->withErrors(['dr_file' => "You don't have permission to upload DR files."]);
        }

        if ($delivery->is_return || $delivery->status !== Delivery::STATUS_DELIVERED) {
            return back()->withErrors(['dr_file' => 'Confirm the delivery first, then upload the signed DR.']);
        }

        $request->validate(
            ['dr_file' => 'required|file|mimes:pdf,jpg,jpeg,png,webp|max:10240'],
            [
                'dr_file.required' => 'Upload the signed DR (PDF or image).',
                'dr_file.mimes'    => 'The signed DR must be a PDF or an image (JPG, PNG, WEBP).',
                'dr_file.max'      => 'The signed DR may not be larger than 10 MB.',
            ],
        );

        $transaction = $delivery->transaction;
        $file        = $request->file('dr_file');
        $path        = $file->store("delivery-receipts/{$transaction->id}", 'local');
        $oldPath     = $delivery->dr_file_path;

        try {
            $delivery->forceFill([
                'dr_file_path' => $path,
                'dr_file_name' => $file->getClientOriginalName(),
            ])->save();
        } catch (\Throwable $e) {
            $this->discardFile($path);
            throw $e;
        }

        if ($oldPath && $oldPath !== $path) {
            $this->discardFile($oldPath);
        }

        ActivityLog::record(
            'delivery.dr_uploaded',
            ($oldPath ? 'Replaced' : 'Uploaded') . " signed DR {$delivery->dr_number} for “{$transaction->name}”",
            $transaction,
            ['delivery_id' => $delivery->id, 'dr_number' => $delivery->dr_number, 'file' => $delivery->dr_file_name],
            $transaction->name,
        );

        return back()->with('stock', "Signed copy of DR {$delivery->dr_number} uploaded.");
    }

    /** Void a DR that has not been confirmed yet. */
    public function cancel(Delivery $delivery)
    {
        if (Gate::denies('cancel', $delivery)) {
            return back()->withErrors(['items' => "You don't have permission to void DRs."]);
        }

        $transaction = $delivery->transaction;

        try {
            $this->drs->cancel($delivery);
        } catch (\RuntimeException $e) {
            return back()->withErrors(['items' => $e->getMessage()]);
        }

        ActivityLog::record(
            'delivery.dr_cancelled',
            "Voided DR {$delivery->dr_number} for “{$transaction->name}”",
            $transaction,
            ['delivery_id' => $delivery->id, 'dr_number' => $delivery->dr_number],
            $transaction->name,
        );

        return back()->with('stock', "DR {$delivery->dr_number} voided. Its units can go on a new DR.");
    }

    /** Return delivered items: restock the good ones, write off the rest, replace or reduce the order. */
    public function returnItems(Request $request, Transaction $transaction)
    {
        if (Gate::denies('recordReturn', $transaction)) {
            return back()->withErrors(['items' => "You don't have permission to record returns."]);
        }

        $validated = $request->validate($this->returnRules());

        if (collect($validated['items'])->sum(fn ($i) => (int) $i['quantity']) <= 0) {
            return back()->withErrors(['items' => 'Enter a quantity to return for at least one item.']);
        }

        try {
            $delivery = $transaction->recordReturn(
                $validated['items'],
                auth()->id(),
                $validated['note'] ?? null,
                $validated['request_token'] ?? null,
            );
        } catch (InsufficientStockException $e) {
            return back()->withErrors(['items' => $e->getMessage()]);
        } catch (\RuntimeException $e) {
            return back()->withErrors(['items' => $e->getMessage()]);
        }

        $target = $transaction->isFullyDelivered()
            ? null
            : $transaction->returnToDeliveryStage(auth()->id(), 'Items returned: sent back to delivery');

        $items      = $delivery->items()->get();
        $returned   = (int) abs($items->sum('quantity'));
        $writtenOff = (int) $items->sum('written_off_quantity');
        $restocked  = $returned - $writtenOff;
        $cancelled  = (int) abs($items->where('needs_replacement', false)->sum('quantity'));

        if ($delivery->wasRecentlyCreated) {
            ActivityLog::record(
                'delivery.returned',
                "Recorded return for “{$transaction->name}”: {$restocked} restocked, {$writtenOff} written off",
                $transaction,
                [
                    'delivery_id'   => $delivery->id,
                    'returned'      => $returned,
                    'restocked'     => $restocked,
                    'written_off'   => $writtenOff,
                    'cancelled'     => $cancelled,
                    'moved_back_to' => $target?->stage_name,
                    'note'          => $delivery->note,
                ],
                $transaction->name,
            );
            Notifier::returnRecorded($transaction, $restocked, $writtenOff);
        }

        [$ordered, $delivered] = $this->totals($transaction);

        $message = "Return saved: {$restocked} back in stock";
        $message .= $writtenOff > 0 ? ", {$writtenOff} written off (not restocked)." : '.';
        $message .= $cancelled > 0 ? " Order reduced by {$cancelled} (no replacement)." : '';
        $message .= " {$delivered} of {$ordered} now delivered.";

        if ($target) {
            $message .= " Moved back to {$target->stage_name}.";
        }

        return back()->with('stock_returned', $message);
    }

    /** The softcopy is private: only users allowed by DeliveryPolicy. */
    public function drFile(Delivery $delivery)
    {
        Gate::authorize('viewFile', $delivery);

        abort_unless(
            $delivery->dr_file_path && Storage::disk('local')->exists($delivery->dr_file_path),
            404
        );

        return Storage::disk('local')->response($delivery->dr_file_path, $delivery->dr_file_name);
    }

    private function discardFile(?string $path): void
    {
        if ($path) {
            Storage::disk('local')->delete($path);
        }
    }
}