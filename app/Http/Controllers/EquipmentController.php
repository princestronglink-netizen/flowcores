<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Client;
use App\Models\Equipment;
use App\Policies\EquipmentPolicy;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/**
 * PERMISSIONS (EquipmentPolicy):
 *   index, history                                   -> viewAny (equipment.view)
 *   store                                            -> create  (equipment.create)
 *   update                                           -> update  (equipment.edit)   details only
 *   destroy                                          -> delete  (equipment.delete)
 *   requestPullOut / completePullOut / cancelPullOut -> moveTo  (equipment.stage.{column}.move)
 *   issueToSite / transfer / dispose                 -> moveTo  (equipment.stage.{column}.move)
 *
 * The page is a board (like the pipeline). The column of a unit is worked out from its
 * location, condition and pull-out status (see equipmentMeta.js -> columnOf).
 *
 * RULES:
 *  - Nothing changes by itself. The user picks the condition and location in a modal.
 *  - Flow: At client -> Needs pull-out -> Pulled out -> (Service | For disposal).
 *  - Completing a pull-out only records where the unit is. It stays in "Pulled out" and its
 *    condition is NOT changed. The user then moves it with Move (location + condition),
 *    and from "Pulled out" the only choices are Service (service_unit) or For disposal.
 *  - A unit at a client (or waiting for pull-out) can never go straight to Service or For disposal.
 *  - A service unit stays in the "In stock" column (it shows a badge).
 *  - Location and condition are changed ONLY through Issue / Move / Pull out, so the history stays correct.
 */
class EquipmentController extends Controller
{
    private const BOARD_LIMIT = 1000;

    public function index(Request $request)
    {
        Gate::authorize('viewAny', Equipment::class);

        // Disposed units are archived: they stay in the database but are not on the board.
        $total    = Equipment::whereNull('disposed_at')->count();
        $disposed = Equipment::whereNotNull('disposed_at')->count();

        // Everything is sent at once: search and filters run in the browser, like the pipeline board.
        $equipment = Equipment::with('client:id,client_name')
            ->whereNull('disposed_at')
            ->orderByRaw("CASE WHEN pull_out_status = 'for_pull_out' THEN 0 ELSE 1 END")
            ->orderBy('pull_out_due_date')
            ->latest('id')
            ->limit(self::BOARD_LIMIT)
            ->get();

        $user = $request->user();

        return Inertia::render('Equipment/Index', [
            'equipment' => $equipment,
            'clients'   => Client::orderBy('client_name')->get(['id', 'client_name']),
            'total'     => $total,
            'disposed'  => $disposed,
            'limit'     => self::BOARD_LIMIT,
            'can'       => [
                'create'  => $user->can('create', Equipment::class),
                'edit'    => $user->can('update', Equipment::class),
                'delete'  => $user->can('delete', Equipment::class),
                // Columns / zones this user may move cards INTO.
                'columns' => collect(EquipmentPolicy::COLUMNS)
                    ->filter(fn ($c) => $user->can('moveTo', [Equipment::class, $c]))
                    ->values(),
            ],
        ]);
    }

    /** Fields that describe the unit itself. */
    protected function detailRules(?Equipment $equipment = null): array
    {
        return [
            'property_tag'  => ['nullable', 'string', 'max:100', Rule::unique('equipment', 'property_tag')->ignore($equipment?->id)],
            'name'          => 'required|string|max:255',
            'brand'         => 'nullable|string|max:255',
            'model'         => 'nullable|string|max:255',
            'serial_number' => 'nullable|string|max:255',
            'remarks'       => 'nullable|string|max:1000',
        ];
    }

    public function store(Request $request)
    {
        Gate::authorize('create', Equipment::class);

        $data = $request->validate($this->detailRules() + [
            'condition'       => ['required', Rule::in(Equipment::CONDITIONS)],
            'location_type'   => ['required', Rule::in(Equipment::LOCATIONS)],
            'client_id'       => 'nullable|required_if:location_type,client_site|exists:clients,id',
            'location_detail' => 'nullable|string|max:255',
        ]);
        $data['client_id']       = $data['location_type'] === 'client_site' ? ($data['client_id'] ?? null) : null;
        $data['pull_out_status'] = Equipment::PULL_NONE;

        $equipment = DB::transaction(function () use ($data) {
            $equipment = Equipment::create($data);
            $equipment->load('client');
            $equipment->log('created', null, $equipment->condition, $equipment->locationText());

            return $equipment;
        });

        ActivityLog::record(
            'equipment.created',
            "Added equipment “{$equipment->name}”",
            $equipment, ['new' => $data], $equipment->name,
        );

        return back();
    }

    /** Edit the details only. Where it is and its condition change through Issue / Move / Pull out. */
    public function update(Request $request, Equipment $equipment)
    {
        Gate::authorize('update', $equipment);

        $data = $request->validate($this->detailRules($equipment));
        $old  = $equipment->only(array_keys($data));

        $equipment->update($data);

        ActivityLog::record(
            'equipment.updated',
            "Updated equipment “{$equipment->name}”",
            $equipment, ['old' => $old, 'new' => $data], $equipment->name,
        );

        return back();
    }

    public function destroy(Equipment $equipment)
    {
        Gate::authorize('delete', $equipment);

        $name = $equipment->name;
        $equipment->delete();

        ActivityLog::record('equipment.deleted', "Deleted equipment “{$name}”", $equipment, [], $name);

        return back();
    }

    /** JSON history for the detail modal, newest first. */
    public function history(Equipment $equipment)
    {
        Gate::authorize('viewAny', Equipment::class);

        return response()->json(
            $equipment->logs()->with('user:id,name')->latest()->latest('id')->limit(100)->get()->map(fn ($l) => [
                'id'         => $l->id,
                'event'      => $l->event,
                'from'       => $l->from_value,
                'to'         => $l->to_value,
                'note'       => $l->note,
                'by'         => $l->user?->name,
                'created_at' => $l->created_at?->toIso8601String(),
            ])
        );
    }

    /* ------------------------------ Pull-out ------------------------------ */

    /** Mark a unit at a client site as "needs pull-out". */
    public function requestPullOut(Request $request, Equipment $equipment)
    {
        Gate::authorize('moveTo', [Equipment::class, 'needs']);

        if ($equipment->location_type !== 'client_site') {
            return back()->withErrors(['pull_out' => 'Only equipment at a client site can be marked for pull-out.']);
        }
        if ($equipment->pull_out_status === Equipment::PULL_NEEDED) {
            return back()->withErrors(['pull_out' => 'This equipment is already marked for pull-out.']);
        }

        $data = $request->validate([
            'pull_out_reason'   => 'required|string|max:255',
            'pull_out_due_date' => 'nullable|date',
        ]);

        $equipment->update($data + ['pull_out_status' => Equipment::PULL_NEEDED, 'pulled_out_at' => null]);
        $equipment->log('pull_out_requested', null, $data['pull_out_due_date'] ?? null, $data['pull_out_reason']);

        ActivityLog::record(
            'equipment.pull_out_requested',
            "Marked “{$equipment->name}” for pull-out",
            $equipment, $data, $equipment->name,
        );

        return back();
    }

    /** Change the reason or the due date while the unit is still waiting to be pulled out. */
    public function updatePullOut(Request $request, Equipment $equipment)
    {
        Gate::authorize('moveTo', [Equipment::class, 'needs']);

        if ($equipment->pull_out_status !== Equipment::PULL_NEEDED) {
            return back()->withErrors(['pull_out' => 'This equipment is not marked for pull-out.']);
        }

        $data = $request->validate([
            'pull_out_reason'   => 'required|string|max:255',
            'pull_out_due_date' => 'nullable|date',
        ]);

        $oldDue = $equipment->pull_out_due_date?->toDateString();

        $equipment->update($data);
        $equipment->log('pull_out_updated', $oldDue, $data['pull_out_due_date'] ?? null, $data['pull_out_reason']);

        ActivityLog::record(
            'equipment.pull_out_updated',
            "Changed the pull-out of “{$equipment->name}”",
            $equipment, $data, $equipment->name,
        );

        return back();
    }

    /**
     * The unit is physically out: record where it is. Condition is NOT touched.
     * It stays in "Pulled out" until the user moves it (transfer / issue).
     */
    public function completePullOut(Request $request, Equipment $equipment)
    {
        Gate::authorize('moveTo', [Equipment::class, 'needs']);

        if ($equipment->pull_out_status !== Equipment::PULL_NEEDED) {
            return back()->withErrors(['pull_out' => 'This equipment is not marked for pull-out.']);
        }

        $data = $request->validate([
            'location_type'   => ['required', Rule::in(['warehouse', 'service_center', 'other'])],
            'location_detail' => 'nullable|string|max:255',
            'note'            => 'nullable|string|max:255',
        ]);

        $equipment->load('client');
        $from = $equipment->locationText();

        DB::transaction(function () use ($equipment, $data, $from) {
            $equipment->update([
                'location_type'     => $data['location_type'],
                'location_detail'   => $data['location_detail'] ?? null,
                'client_id'         => null,
                'pull_out_status'   => Equipment::PULL_DONE,
                'pulled_out_at'     => now(),
                'pull_out_due_date' => null,
            ]);
            $equipment->load('client');

            $equipment->log('pulled_out', $from, $equipment->locationText(), $data['note'] ?? null);
        });

        ActivityLog::record(
            'equipment.pulled_out',
            "Pulled out “{$equipment->name}” from {$from}",
            $equipment, $data, $equipment->name,
        );

        return back();
    }

    public function cancelPullOut(Equipment $equipment)
    {
        Gate::authorize('moveTo', [Equipment::class, 'client']);

        if ($equipment->pull_out_status !== Equipment::PULL_NEEDED) {
            return back();
        }

        $equipment->update(['pull_out_status' => Equipment::PULL_NONE, 'pull_out_reason' => null, 'pull_out_due_date' => null]);
        $equipment->log('pull_out_cancelled');

        return back();
    }

    /* ------------------------------- Moves -------------------------------- */

    /** Send a unit that is NOT at a client to a client site. */
    public function issueToSite(Request $request, Equipment $equipment)
    {
        Gate::authorize('moveTo', [Equipment::class, 'client']);

        if ($equipment->location_type === 'client_site') {
            return back()->withErrors(['move' => 'This equipment is already at a client site. Pull it out first.']);
        }
        if ($equipment->condition === 'for_disposal') {
            return back()->withErrors(['move' => 'Equipment marked for disposal cannot be issued to a site.']);
        }
        if ($equipment->pull_out_status === Equipment::PULL_DONE) {
            return back()->withErrors(['move' => 'A pulled-out unit can only go to Service or For disposal.']);
        }

        $data = $request->validate([
            'client_id'       => 'required|exists:clients,id',
            'location_detail' => 'nullable|string|max:255',
            'note'            => 'nullable|string|max:255',
        ]);

        $equipment->load('client');
        $from = $equipment->locationText();

        DB::transaction(function () use ($equipment, $data, $from) {
            $equipment->update([
                'location_type'     => 'client_site',
                'client_id'         => $data['client_id'],
                'location_detail'   => $data['location_detail'] ?? null,
                'pull_out_status'   => Equipment::PULL_NONE,
                'pull_out_reason'   => null,
                'pull_out_due_date' => null,
                'pulled_out_at'     => null,
            ]);
            $equipment->load('client');

            $equipment->log('issued', $from, $equipment->locationText(), $data['note'] ?? null);
        });

        ActivityLog::record(
            'equipment.issued',
            "Issued “{$equipment->name}” to {$equipment->locationText()}",
            $equipment, $data, $equipment->name,
        );

        return back();
    }

    /** Archive a unit that is marked "For disposal". It leaves the board but its history is kept. */
    public function dispose(Request $request, Equipment $equipment)
    {
        Gate::authorize('moveTo', [Equipment::class, 'disposed']);

        if ($equipment->disposed_at) {
            return back();
        }
        if ($equipment->location_type === 'client_site') {
            return back()->withErrors(['move' => 'This equipment is at a client site. Pull it out first.']);
        }
        if ($equipment->condition !== 'for_disposal') {
            return back()->withErrors(['move' => 'Only equipment marked "For disposal" can be disposed.']);
        }

        $equipment->load('client');
        $from = $equipment->locationText();

        DB::transaction(function () use ($equipment, $from) {
            $equipment->update(['disposed_at' => now(), 'pull_out_status' => Equipment::PULL_NONE]);
            $equipment->log('disposed', $from, null);
        });

        ActivityLog::record(
            'equipment.disposed',
            "Disposed “{$equipment->name}”",
            $equipment, ['from' => $from], $equipment->name,
        );

        return back();
    }

    /**
     * Move a unit between warehouse / service center / other, and set its condition.
     * Units at a client (or waiting for pull-out) are refused: pull them out first.
     */
    public function transfer(Request $request, Equipment $equipment)
    {
        if ($equipment->location_type === 'client_site') {
            return back()->withErrors(['move' => 'This equipment is at a client site. Pull it out first, then move it.']);
        }
        if ($equipment->pull_out_status === Equipment::PULL_NEEDED) {
            return back()->withErrors(['move' => 'This equipment is waiting to be pulled out. Complete the pull-out first.']);
        }

        $justPulled = $equipment->pull_out_status === Equipment::PULL_DONE;

        $data = $request->validate([
            'location_type'   => ['required', Rule::in(['warehouse', 'service_center', 'other'])],
            'location_detail' => 'nullable|string|max:255',
            // Right after a pull-out the only choices are Service or For disposal.
            'condition'       => ['required', Rule::in($justPulled ? ['service_unit', 'for_disposal'] : Equipment::CONDITIONS)],
            'note'            => 'nullable|string|max:255',
        ], [
            'condition.in' => $justPulled ? 'A pulled-out unit can only go to Service or For disposal.' : 'Invalid condition.',
        ]);

        // From "Pulled out" the permission is always the one of the target (Service or For disposal),
        // even if the condition did not change.
        $column = $justPulled
            ? ($data['condition'] === 'for_disposal' ? 'disposal' : 'service')
            : $this->columnFor($data['condition'], $equipment->condition);

        Gate::authorize('moveTo', [Equipment::class, $column]);

        $equipment->load('client');
        $from         = $equipment->locationText();
        $oldCondition = $equipment->condition;

        DB::transaction(function () use ($equipment, $data, $from, $oldCondition) {
            $equipment->update([
                'location_type'   => $data['location_type'],
                'location_detail' => $data['location_detail'] ?? null,
                'condition'       => $data['condition'],
                'pull_out_status' => Equipment::PULL_NONE,
                'pulled_out_at'   => null,
            ]);

            $equipment->log('transferred', $from, $equipment->locationText(), $data['note'] ?? null);

            if ($oldCondition !== $data['condition']) {
                $equipment->log('condition', $oldCondition, $data['condition']);
            }
        });

        ActivityLog::record(
            'equipment.transferred',
            "Moved “{$equipment->name}” from {$from} to {$equipment->locationText()}",
            $equipment, $data, $equipment->name,
        );

        return back();
    }

    /**
     * Which permission a move needs.
     * If the condition does not change, the unit just stays in its column ("stock" or "disposal").
     * If it changes, it goes where the NEW condition points.
     */
    private function columnFor(string $condition, string $old): string
    {
        if ($condition === $old) {
            return $old === 'for_disposal' ? 'disposal' : 'stock';
        }

        return match ($condition) {
            'service_unit' => 'service',
            'for_disposal' => 'disposal',
            default        => 'stock',
        };
    }
}