<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ItemPriceHistory extends Model
{
    public const SOURCE_MANUAL   = 'manual';
    public const SOURCE_STOCK_IN = 'stock_in';

    protected $fillable = [
        'item_variant_id', 'price', 'started_at', 'ended_at',
        'source', 'stock_receipt_id', 'user_id', 'note',
    ];

    protected $casts = [
        'price'      => 'decimal:2',
        'started_at' => 'datetime',
        'ended_at'   => 'datetime',
    ];

    public function variant(): BelongsTo
    {
        return $this->belongsTo(ItemVariant::class, 'item_variant_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function receipt(): BelongsTo
    {
        return $this->belongsTo(StockReceipt::class, 'stock_receipt_id');
    }
}