<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

class DeliveryItem extends Model
{
    protected $fillable = [
        'delivery_id',
        'transaction_item_id',
        'quantity',
        'written_off_quantity',
        'reason',
        'needs_replacement',
    ];

    protected $casts = [
        'needs_replacement' => 'boolean',
    ];

    public function delivery()
    {
        return $this->belongsTo(Delivery::class);
    }

    public function transactionItem()
    {
        return $this->belongsTo(TransactionItem::class);
    }

    /** Units that really left (signed DR uploaded) and returns. Use this wherever you sum "delivered". */
    public function scopeConfirmed(Builder $query): Builder
    {
        return $query->whereHas('delivery', fn ($d) => $d->where('status', Delivery::STATUS_DELIVERED));
    }

    /** Units sitting on a DR that is not signed yet (stock not deducted). */
    public function scopePendingDr(Builder $query): Builder
    {
        return $query->whereHas('delivery', fn ($d) => $d->where('status', Delivery::STATUS_PENDING));
    }
}
