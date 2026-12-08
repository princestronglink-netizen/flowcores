<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Concerns\ResolvesPerPage;
use App\Models\Equipment;
use App\Models\EquipmentLog;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;

/**
 * The Equipment LEDGER: every movement of every unit (issued, moved, pulled out, condition, disposed...),
 * who did it and when. Read only. Like the Stock ledger.
 *
 * PERMISSIONS (EquipmentPolicy):
 *   index -> viewLedger (equipment.ledger)
 *
 * Optional ?unit=ID shows the history of one unit (used by "View history" in the Equipment list).
 */
class EquipmentLedgerController extends Controller
{
    use ResolvesPerPage;

    public function index(Request $request)
    {
        Gate::authorize('viewLedger', Equipment::class);

        $search  = trim($request->string('search')->toString());
        $event   = $request->string('event')->toString();
        $unitId  = $request->integer('unit') ?: null;
        $perPage = $this->perPage($request);

        $logs = EquipmentLog::with([
                'equipment:id,name,property_tag,brand,model,serial_number',
                'user:id,name',
            ])
            ->when($unitId, fn ($q) => $q->where('equipment_id', $unitId))
            ->when($event !== '', fn ($q) => $q->where('event', $event))
            ->when($search !== '', function ($q) use ($search) {
                $like = '%' . addcslashes($search, '%_\\') . '%';

                $q->where(function ($q) use ($like) {
                    $q->where('note', 'like', $like)
                        ->orWhere('from_value', 'like', $like)
                        ->orWhere('to_value', 'like', $like)
                        ->orWhereHas('equipment', function ($e) use ($like) {
                            $e->where('name', 'like', $like)
                                ->orWhere('property_tag', 'like', $like)
                                ->orWhere('brand', 'like', $like)
                                ->orWhere('model', 'like', $like)
                                ->orWhere('serial_number', 'like', $like);
                        });
                });
            })
            ->latest()
            ->latest('id')
            ->paginate($perPage)
            ->withQueryString()
            ->through(fn (EquipmentLog $l) => [
                'id'         => $l->id,
                'event'      => $l->event,
                'from'       => $l->from_value,
                'to'         => $l->to_value,
                'note'       => $l->note,
                'by'         => $l->user?->name,
                'created_at' => $l->created_at?->toIso8601String(),
                'unit'       => $l->equipment?->only(['id', 'name', 'property_tag', 'brand', 'model', 'serial_number']),
            ]);

        return Inertia::render('Equipment/Ledger', [
            'logs'    => $logs,
            'unit'    => $unitId ? Equipment::find($unitId, ['id', 'name', 'property_tag']) : null,
            'filters' => [
                'search'   => $search,
                'event'    => $event,
                'unit'     => $unitId ?? '',
                'per_page' => $perPage,
            ],
        ]);
    }
}