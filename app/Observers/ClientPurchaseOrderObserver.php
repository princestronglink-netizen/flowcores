<?php

namespace App\Observers;

use App\Models\ClientPurchaseOrder;
use App\Services\Notifier;
use Illuminate\Support\Facades\DB;

class ClientPurchaseOrderObserver
{
    public function created(ClientPurchaseOrder $cpo): void
    {
        DB::afterCommit(fn () => Notifier::clientPoCreated($cpo));
    }

    public function updated(ClientPurchaseOrder $cpo): void
    {
        if ($cpo->wasChanged('status') && $cpo->status === 'confirmed') {
            DB::afterCommit(fn () => Notifier::clientPoConfirmed($cpo));
        }
    }
}