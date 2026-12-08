<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Concerns\ResolvesPerPage;
use App\Models\Client;
use App\Models\Equipment;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;

/**
 * The Equipment LIST: every unit with its details, like the Items page.
 * Search, status filter and page size run on the server.
 *
 * PERMISSIONS (EquipmentPolicy):
 *   index -> viewAny (equipment.view)
 * Create / edit / delete use the same routes as the board (EquipmentController).
 */
class EquipmentListController extends Controller
{
    use ResolvesPerPage;

    /**
     * Same names as the board columns, plus:
     *   service  = every unit whose condition is "Service unit"
     *   disposed = archived units (they are not on the board)
     */
    private const STATUSES = ['stock', 'client', 'needs', 'pulled', 'service', 'disposal', 'disposed'];

    public function index(Request $request)
    {
        Gate::authorize('viewAny', Equipment::class);

        $status  = $request->string('status')->toString();
        $status  = in_array($status, self::STATUSES, true) ? $status : 'all';
        $search  = trim($request->string('search')->toString());
        $perPage = $this->perPage($request);

        $equipment = $this->applyStatus(Equipment::with('client:id,client_name'), $status)
            ->when($search !== '', function ($q) use ($search) {
                $like = '%' . addcslashes($search, '%_\\') . '%';

                $q->where(function ($q) use ($like) {
                    $q->where('name', 'like', $like)
                        ->orWhere('property_tag', 'like', $like)
                        ->orWhere('brand', 'like', $like)
                        ->orWhere('model', 'like', $like)
                        ->orWhere('serial_number', 'like', $like)
                        ->orWhere('location_detail', 'like', $like)
                        ->orWhereHas('client', fn ($c) => $c->where('client_name', 'like', $like));
                });
            })
            ->latest()
            ->latest('id')
            ->paginate($perPage)
            ->withQueryString();

        $counts = ['all' => Equipment::whereNull('disposed_at')->count()];
        foreach (self::STATUSES as $s) {
            $counts[$s] = $this->applyStatus(Equipment::query(), $s)->count();
        }

        $user = $request->user();

        return Inertia::render('Equipment/List', [
            'equipment' => $equipment,
            'clients'   => Client::orderBy('client_name')->get(['id', 'client_name']),
            'counts'    => $counts,
            'filters'   => [
                'status'   => $status,
                'search'   => $search,
                'per_page' => $perPage,
            ],
            'can'       => [
                'create' => $user->can('create', Equipment::class),
                'edit'   => $user->can('update', Equipment::class),
                'delete' => $user->can('delete', Equipment::class),
                'ledger' => $user->can('viewLedger', Equipment::class),
            ],
        ]);
    }

    /** One rule per status. Keep in sync with equipmentMeta.js -> columnOf. */
    private function applyStatus(Builder $q, string $status): Builder
    {
        if ($status === 'disposed') {
            return $q->whereNotNull('disposed_at');
        }

        $q->whereNull('disposed_at');

        $notPull = fn (Builder $q, string $value) => $q->where(
            fn ($w) => $w->whereNull('pull_out_status')->orWhere('pull_out_status', '!=', $value)
        );

        return match ($status) {
            'needs'    => $q->where('location_type', 'client_site')->where('pull_out_status', Equipment::PULL_NEEDED),
            'client'   => $notPull($q->where('location_type', 'client_site'), Equipment::PULL_NEEDED),
            'pulled'   => $q->where('location_type', '!=', 'client_site')->where('pull_out_status', Equipment::PULL_DONE),
            'stock'    => $notPull($q->where('location_type', '!=', 'client_site'), Equipment::PULL_DONE)
                              ->where('condition', '!=', 'for_disposal'),
            'disposal' => $notPull($q->where('location_type', '!=', 'client_site'), Equipment::PULL_DONE)
                              ->where('condition', 'for_disposal'),
            'service'  => $q->where('condition', 'service_unit'),
            default    => $q,
        };
    }
}