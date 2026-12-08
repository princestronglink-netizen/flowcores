<?php

namespace App\Policies;

use App\Models\User;

/**
 * Stock reports (stock on hand, flow, movements, received).
 * Reports have no model, so the policy is registered against App\Services\StockReport.
 * Used the same way by the controller and by HandleInertiaRequests
 * ($user->can('viewAny', StockReport::class)).
 *
 * Permissions: report.view / report.export
 * Buying price and stock value also need amounts.view (checked in StockReportController).
 */
class StockReportPolicy
{
    /** Open the Stock reports page and preview a report. */
    public function viewAny(User $user): bool
    {
        return $user->can('report.view');
    }

    /** Download the CSV or open the print page. Also needs report.view. */
    public function export(User $user): bool
    {
        return $user->can('report.view') && $user->can('report.export');
    }
}
