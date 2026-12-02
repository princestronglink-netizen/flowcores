<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Transaction;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * Billing of a won deal to the client.
 *
 * PERMISSION: markBilled (billing.mark) for marking, correcting and undoing.
 * ACTIVITY LOG: transaction.billed / billing_updated / billing_removed.
 * Saved quietly so the LogsActivity trait doesn't add a second "transaction.updated" entry.
 */
class TransactionBillingController extends Controller
{
    /** Mark as billed, or correct the details of an existing billing. */
    public function update(Request $request, Transaction $transaction)
    {
        Gate::authorize('markBilled', $transaction);

        $data = $request->validate([
            'billed_on'         => 'required|date_format:Y-m-d|before_or_equal:today',
            'billing_reference' => 'required|string|max:100',
            'billing_note'      => 'nullable|string|max:1000',
        ], [], [
            'billed_on'         => 'billing date',
            'billing_reference' => 'invoice number',
            'billing_note'      => 'note',
        ]);

        if ($transaction->status !== 'won') {
            return back()->withErrors(['billing' => 'Only done (won) deals can be marked as billed.']);
        }

        DB::transaction(function () use ($transaction, $data, $request) {
            $row       = Transaction::whereKey($transaction->id)->lockForUpdate()->firstOrFail();
            $wasBilled = $row->isBilled();

            $row->forceFill([
                'billed_on'         => $data['billed_on'],
                'billing_reference' => $data['billing_reference'],
                'billing_note'      => $data['billing_note'] ?? null,
                // Keep the person who first marked it; corrections are in the activity log.
                'billed_by'         => $wasBilled ? $row->billed_by : $request->user()->id,
            ])->saveQuietly();

            ActivityLog::record(
                $wasBilled ? 'transaction.billing_updated' : 'transaction.billed',
                $wasBilled
                    ? "Updated the billing of “{$row->name}” ({$data['billing_reference']})"
                    : "Marked “{$row->name}” as billed ({$data['billing_reference']})",
                $row,
                [
                    'billed_on'         => $data['billed_on'],
                    'billing_reference' => $data['billing_reference'],
                    'amount'            => $row->amount,
                ],
                $row->name,
            );
        });

        return back()->with('success', 'Billing saved.');
    }

    /** Undo: back to "not billed" (for a billing marked by mistake). */
    public function destroy(Transaction $transaction)
    {
        Gate::authorize('markBilled', $transaction);

        DB::transaction(function () use ($transaction) {
            $row = Transaction::whereKey($transaction->id)->lockForUpdate()->firstOrFail();

            if (! $row->isBilled()) {
                return;
            }

            $previous = [
                'billed_on'         => $row->billed_on->toDateString(),
                'billing_reference' => $row->billing_reference,
            ];

            $row->forceFill([
                'billed_on'         => null,
                'billed_by'         => null,
                'billing_reference' => null,
                'billing_note'      => null,
            ])->saveQuietly();

            ActivityLog::record(
                'transaction.billing_removed',
                "Removed the billed mark from “{$row->name}” ({$previous['billing_reference']})",
                $row,
                $previous,
                $row->name,
            );
        });

        return back()->with('success', 'Marked as not billed.');
    }
}
