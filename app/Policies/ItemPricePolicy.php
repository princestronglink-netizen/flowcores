<?php

namespace App\Policies;

use App\Models\ItemPriceHistory;
use App\Models\User;

/**
 * Buying prices (current price + price history of every variant).
 * The model argument is optional so the same ability works for a class-level check used by
 * HandleInertiaRequests ($user->can('update', ItemPriceHistory::class)).
 *
 * Permissions: price.view / price.edit
 */
class ItemPricePolicy
{
    /** See the Price tracker and the price history of a variant. */
    public function viewAny(User $user): bool
    {
        return $user->can('price.view');
    }

    /** Set a new buying price by hand. */
    public function update(User $user, ?ItemPriceHistory $history = null): bool
    {
        return $user->can('price.edit');
    }
}