<?php

namespace App\Policies;

use App\Models\Delivery;
use App\Models\Pipeline;
use App\Models\User;

class DeliveryPolicy
{
    /** Delivery receipts list. */
    public function viewAny(User $user): bool
    {
        return $user->can('delivery.view');
    }

    /** Printable DR. Whoever creates DRs must be able to print them. */
    public function print(User $user, Delivery $delivery): bool
    {
        return $user->can('delivery.view') || $user->can('delivery.record');
    }

    /** Signed softcopy. Also linked from the pipeline board. */
    public function viewFile(User $user, Delivery $delivery): bool
    {
        return $user->can('delivery.view')
            || $user->can('delivery.record')
            || $user->can('viewAny', Pipeline::class);
    }

    /** Upload the signed DR. Same rule as recording a delivery on the transaction. */
    public function confirm(User $user, Delivery $delivery): bool
    {
        return $delivery->transaction !== null
            && $user->can('recordDelivery', $delivery->transaction);
    }

    /** Void an unsigned DR. */
    public function cancel(User $user, Delivery $delivery): bool
    {
        return $this->confirm($user, $delivery);
    }
}