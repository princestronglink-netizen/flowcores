<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Delivery extends Model
{
    public const STATUS_PENDING   = 'pending';
    public const STATUS_DELIVERED = 'delivered';
    public const STATUS_CANCELLED = 'cancelled';

    /** Keep in sync with resources/js/Components/Pipeline/returnReasons.js */
    public const RETURN_REASONS = [
        'damaged'   => 'Damaged',
        'defective' => 'Defective',
        'expired'   => 'Expired',
        'lost'      => 'Lost / missing',
        'other'     => 'Other',
    ];

    protected $fillable = [
        'transaction_id',
        'delivered_by',
        'delivered_at',
        'note',
        'dr_number',
        'dr_series',
        'dr_file_path',
        'dr_file_name',
        'is_return',
        'status',
        'confirmed_at',
        'confirmed_by',
        'cancelled_at',
        'request_token',
    ];

    protected $casts = [
        'delivered_at' => 'datetime',
        'confirmed_at' => 'datetime',
        'cancelled_at' => 'datetime',
        'is_return'    => 'boolean',
        'dr_series'    => 'integer',
    ];

    // Never send the storage path to the browser, send URLs instead.
    protected $hidden  = ['dr_file_path'];
    protected $appends = ['dr_file_url', 'dr_print_url'];

    public function getDrFileUrlAttribute(): ?string
    {
        return $this->dr_file_path ? route('deliveries.dr-file', $this->id) : null;
    }

    public function getDrPrintUrlAttribute(): ?string
    {
        return $this->dr_series ? route('deliveries.print', $this->id) : null;
    }

    public function transaction(): BelongsTo
    {
        return $this->belongsTo(Transaction::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(DeliveryItem::class);
    }

    public function deliverer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'delivered_by');
    }
}
