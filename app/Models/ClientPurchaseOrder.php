<?php

namespace App\Models;

use App\Models\Concerns\KeepsClientDetails;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;

/**
 * The client's own order, sent after they accept a quotation.
 * Starts as a copy of the transaction's items. While it is a DRAFT it follows every edit made to the
 * transaction / quotation (syncFromTransaction). It cannot be edited by hand.
 * Confirming (client PO number + date required) freezes it and copies the final items, markup, VAT
 * and amount onto the transaction, so delivery and stock code keeps reading transaction_items unchanged.
 * Confirming also freezes the quotation (the final quotation is stored first, then the items are replaced).
 */
class ClientPurchaseOrder extends Model
{
    use KeepsClientDetails;

    public const STATUSES = [
        'draft'     => 'Draft',
        'confirmed' => 'Confirmed',
        'cancelled' => 'Cancelled',
    ];

    protected $fillable = [
        'cpo_number', 'client_po_number', 'client_po_date', 'status', 'amount', 'note', 'confirmed_at',
        'markup_percent', 'vat_percent', 'remarks', 'prepared_by', 'prepared_by_position',
        'transaction_id', 'quotation_id', 'client_id', 'client_contact_person_id', 'created_by',
    ];

    protected $casts = [
        'client_po_date' => 'date:Y-m-d',
        'confirmed_at'   => 'datetime',
        'markup_percent' => 'float',
        'vat_percent'    => 'float',
    ];

    // Same breakdown fields the transaction exposes. `total` is the grand total.
    protected $appends = ['subtotal', 'markup_amount', 'vat_amount', 'total'];

    protected static function booted(): void
    {
        static::created(function (self $po) {
            $po->forceFill(['cpo_number' => sprintf('CPO-%d-%05d', now()->year, $po->id)])->saveQuietly();
        });
    }

    public function items(): HasMany { return $this->hasMany(ClientPurchaseOrderItem::class); }

    public function transaction(): BelongsTo { return $this->belongsTo(Transaction::class); }

    public function quotation(): BelongsTo { return $this->belongsTo(Quotation::class); }

    public function client(): BelongsTo { return $this->belongsTo(Client::class)->withDefault(); }

    public function contactPerson(): BelongsTo
    {
        return $this->belongsTo(ClientContactPerson::class, 'client_contact_person_id')->withDefault();
    }

    /* ------------------------------- Pricing ------------------------------- */

    public function currentBreakdown(): array
    {
        $subtotal = $this->items->sum(fn ($i) => $i->quantity * $i->unit_price);

        return Transaction::breakdown(
            (float) $subtotal,
            (float) $this->markup_percent,
            (float) $this->vat_percent
        );
    }

    public function getSubtotalAttribute(): float     { return $this->currentBreakdown()['subtotal']; }
    public function getMarkupAmountAttribute(): float { return $this->currentBreakdown()['markup_amount']; }
    public function getVatAmountAttribute(): float    { return $this->currentBreakdown()['vat_amount']; }
    public function getTotalAttribute(): float        { return $this->currentBreakdown()['total']; }

    /* -------------------------------- Rules -------------------------------- */

    /** Why this record can't be confirmed right now, or null if it can. */
    public function lockReason(): ?string
    {
        if ($this->status === 'cancelled') {
            return "A cancelled client purchase order can't be changed.";
        }

        $tx = $this->transaction;

        if (! $tx || $tx->status !== 'open') {
            return 'The transaction is already closed.';
        }

        if ($tx->deliveries()->exists() || $tx->isLegacyDeducted()) {
            return 'Goods from this transaction were already delivered, so the order is locked. Return them first.';
        }

        return null;
    }

    /**
     * DRAFT only: re-copy the transaction's current items and pricing into this PO.
     * Called after the quotation / transaction is edited. A confirmed or cancelled PO is never touched.
     */
    public function syncFromTransaction(): void
    {
        if ($this->status !== 'draft') {
            return;
        }

        DB::transaction(function () {
            $tx    = $this->transaction()->firstOrFail();
            $lines = $tx->items()->get();

            $this->items()->delete();
            $this->items()->createMany($lines->map(fn ($l) => [
                'item_variant_id' => $l->item_variant_id,
                'item_name'       => $l->item_name,
                'brand_name'      => $l->brand_name,
                'quantity'        => $l->quantity,
                'unit_price'      => $l->unit_price,
            ])->all());

            $subtotal = $lines->sum(fn ($l) => $l->quantity * $l->unit_price);

            $this->update([
                'client_id'                => $tx->client_id,
                'client_contact_person_id' => $tx->client_contact_person_id,
                'markup_percent'       => $tx->markup_percent,
                'vat_percent'          => $tx->vat_percent,
                'remarks'              => $tx->remarks,
                'prepared_by'          => $tx->prepared_by,
                'prepared_by_position' => $tx->prepared_by_position,
                'amount'               => Transaction::breakdown(
                    (float) $subtotal,
                    (float) $tx->markup_percent,
                    (float) $tx->vat_percent
                )['total'],
            ]);

            $this->unsetRelation('items');
        });
    }

    /** Copy this order's items, markup, VAT and details onto the transaction (replaces its items). */
    public function syncToTransaction(): void
    {
        $tx    = $this->transaction()->firstOrFail();
        $lines = $this->items()->get();

        $tx->items()->delete();
        $tx->items()->createMany($lines->map(fn ($l) => [
            'item_variant_id' => $l->item_variant_id,
            'item_name'       => $l->item_name,
            'brand_name'      => $l->brand_name,
            'quantity'        => $l->quantity,
            'unit_price'      => $l->unit_price,
        ])->all());

        // Everything the quotation prints now follows the PO.
        $tx->update([
            'markup_percent'       => $this->markup_percent,
            'vat_percent'          => $this->vat_percent,
            'remarks'              => $this->remarks,
            'prepared_by'          => $this->prepared_by,
            'prepared_by_position' => $this->prepared_by_position,
        ]);

        // amount = subtotal + markup + VAT, computed in one place.
        $tx->refresh()->syncAmount();
    }

    /**
     * draft -> confirmed. The client's PO number and PO date are REQUIRED and are entered here.
     * Updates the transaction's items and amount. After this the PO can no longer change.
     *
     * @throws \RuntimeException
     */
    public function confirm(?int $by, string $clientPoNumber, string $clientPoDate): void
    {
        DB::transaction(function () use ($by, $clientPoNumber, $clientPoDate) {
            // Lock the transaction first so a delivery can't slip in while we replace its items.
            $tx = Transaction::whereKey($this->transaction_id)->lockForUpdate()->firstOrFail();
            $this->refresh();
            $this->setRelation('transaction', $tx);

            if ($this->status !== 'draft') {
                throw new \RuntimeException('Only a draft client purchase order can be confirmed.');
            }

            if (blank(trim($clientPoNumber)) || blank($clientPoDate)) {
                throw new \RuntimeException("Enter the client's PO number and PO date before confirming.");
            }

            if ($reason = $this->lockReason()) {
                throw new \RuntimeException($reason);
            }

            if ($this->items()->doesntExist()) {
                throw new \RuntimeException('Add at least one item.');
            }

            $this->update([
                'client_po_number' => trim($clientPoNumber),
                'client_po_date'   => $clientPoDate,
            ]);

            // Store the final quotation BEFORE the PO's items replace the transaction's items,
            // so the quotation keeps what was quoted and the cross-check can compare it with the PO.
            $tx->freezeQuotation();

            $this->syncToTransaction();
            $this->update(['status' => 'confirmed', 'confirmed_at' => now()]);

            $tx->stageHistory()->create([
                'pipeline_stage_id' => $tx->pipeline_stage_id,
                'changed_by'        => $by,
                'note'              => "Client PO {$this->client_po_number} confirmed ({$this->cpo_number}): items updated",
            ]);
        });
    }

    /** Called by the pipeline when a transaction enters the "creates client purchase order" stage. */
    public static function generateFor(Transaction $tx, ?int $by = null): ?self
    {
        // One live client PO per transaction (a cancelled one can be replaced).
        if ($tx->clientPurchaseOrders()->where('status', '!=', 'cancelled')->exists()) {
            return null;
        }

        $lines = $tx->items()->get();

        if ($lines->isEmpty()) {
            return null;
        }

        $subtotal = $lines->sum(fn ($l) => $l->quantity * $l->unit_price);

        $po = static::create([
            'status'                   => 'draft',
            'amount'                   => Transaction::breakdown(
                (float) $subtotal,
                (float) $tx->markup_percent,
                (float) $tx->vat_percent
            )['total'],
            'markup_percent'           => $tx->markup_percent,
            'vat_percent'              => $tx->vat_percent,
            'remarks'                  => $tx->remarks,
            'prepared_by'              => $tx->prepared_by,
            'prepared_by_position'     => $tx->prepared_by_position,
            'note'                     => $tx->quotation_number ? "From quotation {$tx->quotation_number}" : null,
            'transaction_id'           => $tx->id,
            'client_id'                => $tx->client_id,
            'client_contact_person_id' => $tx->client_contact_person_id,
            'created_by'               => $by,
        ]);

        $po->items()->createMany($lines->map(fn ($l) => [
            'item_variant_id' => $l->item_variant_id,
            'item_name'       => $l->item_name,
            'brand_name'      => $l->brand_name,
            'quantity'        => $l->quantity,
            'unit_price'      => $l->unit_price,
        ])->all());

        return $po;
    }
}