<?php

namespace App\Services;

use App\Models\ClientPurchaseOrder;
use App\Models\Delivery;
use App\Models\PipelineStage;
use App\Models\StockMovement;
use App\Models\Transaction;
use App\Models\User;
use App\Notifications\SystemNotification;
use Illuminate\Support\Facades\Notification;

/**
 * Who gets notified: everyone allowed to open the related page (including the person who did it).
 * No prices are put in any message, so amounts.view is not an issue.
 * A failed notification is reported but never breaks the real action.
 */
class Notifier
{
    private static function by(): ?string
    {
        return auth()->user() ? 'by ' . auth()->user()->name : null;
    }

    private static function line(array $parts): string
    {
        return collect($parts)->filter()->implode(' · ');
    }

    /* ----------------------------- Transactions ----------------------------- */

    public static function transactionCreated(Transaction $transaction): void
    {
        rescue(function () use ($transaction) {
            self::send('viewAny', Transaction::class, new SystemNotification(
                'transaction',
                "New transaction: {$transaction->name}",
                self::line([$transaction->client?->client_name, $transaction->stage?->stage_name, self::by()]),
                route('pipelines.index', [], false),
            ));
        });
    }

    public static function stageMoved(Transaction $transaction, ?PipelineStage $from, PipelineStage $to): void
    {
        rescue(function () use ($transaction, $from, $to) {
            self::send('viewAny', Transaction::class, new SystemNotification(
                'stage',
                "{$transaction->name} moved to {$to->stage_name}",
                self::line([
                    $transaction->client?->client_name,
                    'From ' . ($from?->stage_name ?? '—') . ' → ' . $to->stage_name,
                    self::by(),
                ]),
                route('pipelines.index', [], false),
            ));
        });
    }

    /* ------------------------------ Client POs ------------------------------ */

    public static function clientPoCreated(ClientPurchaseOrder $cpo): void
    {
        rescue(function () use ($cpo) {
            $transaction = $cpo->transaction;

            self::send('viewAny', ClientPurchaseOrder::class, new SystemNotification(
                'client_po',
                "Client PO {$cpo->cpo_number} created",
                self::line([$transaction?->client?->client_name, $transaction?->name, self::by()]),
                route('client-purchase-orders.index', ['status' => 'all', 'search' => $cpo->cpo_number], false),
            ));
        });
    }

    public static function clientPoConfirmed(ClientPurchaseOrder $cpo): void
    {
        rescue(function () use ($cpo) {
            $transaction = $cpo->transaction;

            self::send('viewAny', ClientPurchaseOrder::class, new SystemNotification(
                'client_po',
                "Client PO {$cpo->cpo_number} confirmed",
                self::line([
                    $transaction?->client?->client_name,
                    $cpo->client_po_number ? "Client PO no. {$cpo->client_po_number}" : null,
                    $transaction?->name,
                    self::by(),
                ]),
                route('client-purchase-orders.index', ['status' => 'all', 'search' => $cpo->cpo_number], false),
            ));
        });
    }

    /* ------------------------------- Deliveries ------------------------------ */

    public static function drIssued(Delivery $delivery): void
    {
        rescue(function () use ($delivery) {
            $transaction = $delivery->transaction;
            $units       = (int) $delivery->items()->sum('quantity');

            self::send('viewAny', Delivery::class, new SystemNotification(
                'delivery',
                "DR {$delivery->dr_number} created",
                self::line([
                    $transaction?->client?->client_name,
                    $units . ($units === 1 ? ' unit' : ' units'),
                    $transaction?->name,
                    self::by(),
                ]),
                route('delivery-receipts.index', ['search' => $delivery->dr_number], false),
            ));
        });
    }

    public static function deliveryConfirmed(Delivery $delivery): void
    {
        rescue(function () use ($delivery) {
            $transaction = $delivery->transaction;
            $units       = (int) $delivery->items()->sum('quantity');

            self::send('viewAny', Delivery::class, new SystemNotification(
                'delivery',
                "DR {$delivery->dr_number} delivered",
                self::line([
                    $transaction?->client?->client_name,
                    $units . ($units === 1 ? ' unit' : ' units'),
                    $transaction?->name,
                    $transaction?->isFullyDelivered() ? 'Fully delivered' : 'Partial delivery',
                    self::by(),
                ]),
                route('delivery-receipts.index', ['search' => $delivery->dr_number], false),
            ));
        });
    }

    public static function returnRecorded(Transaction $transaction, int $restocked, int $writtenOff): void
    {
        rescue(function () use ($transaction, $restocked, $writtenOff) {
            self::send('viewAny', StockMovement::class, new SystemNotification(
                'stock',
                "Return recorded: {$transaction->name}",
                self::line([
                    "{$restocked} restocked",
                    $writtenOff > 0 ? "{$writtenOff} written off" : null,
                    self::by(),
                ]),
                route('stock-movements.index', [], false),
            ));
        });
    }

    /* --------------------------------- Stock --------------------------------- */

    public static function stockIn(int $receiptId, int $units, int $items): void
    {
        rescue(function () use ($receiptId, $units, $items) {
            self::send('viewAny', StockMovement::class, new SystemNotification(
                'stock',
                "Stock received (Receipt #{$receiptId})",
                self::line(["{$units} unit(s) added", "{$items} item(s)", self::by()]),
                route('stock-movements.index', [], false),
            ));
        });
    }

    public static function stockAdjusted(bool $isIn, int $units, int $items, string $reason): void
    {
        rescue(function () use ($isIn, $units, $items, $reason) {
            self::send('viewAny', StockMovement::class, new SystemNotification(
                'stock',
                $isIn ? 'Stock adjusted: added' : 'Stock adjusted: deducted',
                self::line([
                    $units . ($isIn ? ' unit(s) added' : ' unit(s) removed'),
                    "{$items} item(s)",
                    "Reason: {$reason}",
                    self::by(),
                ]),
                route('stock-movements.index', [], false),
            ));
        });
    }

    /* -------------------------------- Sending -------------------------------- */

    private static function send(string $ability, string $model, SystemNotification $notification): void
    {
        $recipients = User::all()->filter(fn (User $user) => $user->can($ability, $model));

        Notification::send($recipients, $notification);
    }
}