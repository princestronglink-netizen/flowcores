<?php

namespace App\Observers;

use App\Models\Transaction;
use App\Services\Notifier;
use Illuminate\Support\Facades\DB;

class TransactionObserver
{
    public function created(Transaction $transaction): void
    {
        DB::afterCommit(fn () => Notifier::transactionCreated($transaction));
    }
}