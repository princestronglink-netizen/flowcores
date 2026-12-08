<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Equipment extends Model
{
    protected $table = 'equipment';

    public const CONDITIONS = ['new', 'service_unit', 'for_disposal'];
    public const LOCATIONS  = ['warehouse', 'client_site', 'service_center', 'other'];

    public const PULL_NONE   = 'none';
    public const PULL_NEEDED = 'for_pull_out';
    public const PULL_DONE   = 'pulled_out';

    protected $fillable = [
        'property_tag', 'name', 'brand', 'model', 'serial_number',
        'condition', 'location_type', 'client_id', 'location_detail',
        'pull_out_status', 'pull_out_reason', 'pull_out_due_date', 'pulled_out_at',
        'remarks', 'disposed_at'
    ];

    protected $casts = [
        'pull_out_due_date' => 'date:Y-m-d',
        'pulled_out_at'     => 'datetime',
        'disposed_at'       => 'datetime',
    ];

    protected $appends = ['is_pull_out_overdue'];

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    public function logs(): HasMany
    {
        return $this->hasMany(EquipmentLog::class);
    }

    /** Needs pull-out and the due date has passed. */
    public function getIsPullOutOverdueAttribute(): bool
    {
        return $this->pull_out_status === self::PULL_NEEDED
            && $this->pull_out_due_date !== null
            && $this->pull_out_due_date->lt(today());
    }

    /** "Client name · detail", "Warehouse · Shelf B", etc. */
    public function locationText(): string
    {
        $base = match ($this->location_type) {
            'client_site'    => $this->client?->client_name ?? 'Client site',
            'service_center' => 'Service center',
            'warehouse'      => 'Warehouse',
            default          => 'Other',
        };

        return trim($base . ($this->location_detail ? " · {$this->location_detail}" : ''));
    }

    public function log(string $event, ?string $from = null, ?string $to = null, ?string $note = null): void
    {
        $this->logs()->create([
            'event'      => $event,
            'from_value' => $from,
            'to_value'   => $to,
            'note'       => $note,
            'user_id'    => auth()->id(),
        ]);
    }
}