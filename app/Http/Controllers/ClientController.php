<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Concerns\ResolvesPerPage;
use App\Models\ActivityLog;
use App\Models\Client;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Inertia\Inertia;

/**
 * PERMISSIONS (ClientPolicy):
 *   index                 -> viewAny (client.view)
 *   store, quickStore     -> create  (client.create)
 *   update, quickStoreContact -> update (client.edit)
 *   destroy               -> delete  (client.delete)
 */
class ClientController extends Controller
{
    use ResolvesPerPage;

    public function index(Request $request)
    {
        Gate::authorize('viewAny', Client::class);

        $search  = trim($request->string('search')->toString());
        $perPage = $this->perPage($request);

        return Inertia::render('Client/Index', [
            'clients' => Client::with('contactPeople')
                ->when($search !== '', function ($q) use ($search) {
                    $like = '%' . addcslashes($search, '%_\\') . '%';

                    $q->where(function ($q) use ($like) {
                        $q->where('client_name', 'like', $like)
                            ->orWhere('address', 'like', $like)
                            ->orWhereHas('contactPeople', function ($c) use ($like) {
                                $c->where('contact_person', 'like', $like)
                                    ->orWhere('contact_number', 'like', $like)
                                    ->orWhere('email', 'like', $like);
                            });
                    });
                })
                ->latest()
                ->latest('id')
                ->paginate($perPage)
                ->withQueryString(),
            'filters' => ['search' => $search, 'per_page' => $perPage],
            'hasAny'  => Client::exists(),
        ]);
    }

    protected function contactRules(): array
    {
        return [
            'contact_person' => 'required|string|max:255',
            'contact_number' => 'nullable|string|max:255',
            'email'          => 'nullable|email|max:255',
        ];
    }

    protected function clientRules(): array
    {
        return [
            'client_name' => 'required|string|max:255',
            'address'     => 'nullable|string|max:500',
        ];
    }

    public function store(Request $request)
    {
        Gate::authorize('create', Client::class);

        $validated = $request->validate($this->clientRules() + [
            'contacts'                  => 'required|array|min:1',
            'contacts.*.contact_person' => 'required|string|max:255',
            'contacts.*.contact_number' => 'nullable|string|max:255',
            'contacts.*.email'          => 'nullable|email|max:255',
        ]);

        $client = Client::create([
            'client_name' => $validated['client_name'],
            'address'     => $validated['address'] ?? null,
        ]);

        foreach ($validated['contacts'] as $contact) {
            $client->contactPeople()->create($contact);
        }

        ActivityLog::record(
            'client.created',
            "Created client “{$client->client_name}”",
            $client,
            ['new' => [
                'client_name' => $client->client_name,
                'address'     => $client->address,
                'contacts'    => collect($validated['contacts'])->pluck('contact_person')->all(),
            ]],
            $client->client_name,
        );

        return redirect()->back();
    }

    /** Contacts are updated by id (not wiped and recreated), so their ids stay the same. */
    public function update(Request $request, Client $client)
    {
        Gate::authorize('update', $client);

        $validated = $request->validate($this->clientRules() + [
            'contacts'                  => 'required|array|min:1',
            'contacts.*.id'             => [
                'nullable', 'integer', 'distinct',
                Rule::exists('client_contact_people', 'id')->where('client_id', $client->id),
            ],
            'contacts.*.contact_person' => 'required|string|max:255',
            'contacts.*.contact_number' => 'nullable|string|max:255',
            'contacts.*.email'          => 'nullable|email|max:255',
        ]);

        $existing = $client->contactPeople()->get();

        $before = [
            'client_name' => $client->client_name,
            'address'     => $client->address,
            'contacts'    => $existing->pluck('contact_person')->all(),
        ];

        // Contacts the user removed in the form
        $keptIds = collect($validated['contacts'])->pluck('id')->filter()->map(fn ($id) => (int) $id)->all();
        $removed = $existing->whereNotIn('id', $keptIds);

        DB::transaction(function () use ($client, $validated, $existing, $removed) {
            $client->update([
                'client_name' => $validated['client_name'],
                'address'     => $validated['address'] ?? null,
            ]);

            foreach ($validated['contacts'] as $row) {
                $data = [
                    'contact_person' => $row['contact_person'],
                    'contact_number' => $row['contact_number'] ?? null,
                    'email'          => $row['email'] ?? null,
                ];

                if (! empty($row['id'])) {
                    $existing->firstWhere('id', (int) $row['id'])->update($data);
                } else {
                    $client->contactPeople()->create($data);
                }
            }

            $removed->each->delete();
        });

        $after = [
            'client_name' => $validated['client_name'],
            'address'     => $validated['address'] ?? null,
            'contacts'    => collect($validated['contacts'])->pluck('contact_person')->all(),
        ];

        if ($before !== $after) {
            ActivityLog::record(
                'client.updated',
                "Updated client “{$client->client_name}”",
                $client,
                ['old' => $before, 'new' => $after],
                $client->client_name,
            );
        }

        return redirect()->back();
    }

    public function destroy(Client $client)
    {
        Gate::authorize('delete', $client);

        $name = $client->client_name;
        $id   = $client->id;

        $client->delete();

        ActivityLog::record(
            'client.deleted',
            "Deleted client “{$name}”",
            $client,
            ['old' => ['client_name' => $name, 'id' => $id]],
            $name,
        );

        return redirect()->back();
    }

    /** Quick-add a client (with its first contact) from inside a form. Needs client.create. */
    public function quickStore(Request $request)
    {
        Gate::authorize('create', Client::class);

        $validated = $request->validate($this->clientRules() + $this->contactRules());

        $client = Client::create([
            'client_name' => $validated['client_name'],
            'address'     => $validated['address'] ?? null,
        ]);

        $client->contactPeople()->create([
            'contact_person' => $validated['contact_person'],
            'contact_number' => $validated['contact_number'] ?? null,
            'email'          => $validated['email'] ?? null,
        ]);

        ActivityLog::record(
            'client.created',
            "Created client “{$client->client_name}” (quick add)",
            $client,
            ['new' => ['client_name' => $client->client_name, 'contacts' => [$validated['contact_person']]]],
            $client->client_name,
        );

        return response()->json($client->load('contactPeople'));
    }

    /** Quick-add a contact person to an existing client from inside a form. Needs client.edit. */
    public function quickStoreContact(Request $request, Client $client)
    {
        Gate::authorize('update', $client);

        $validated = $request->validate($this->contactRules());

        $contact = $client->contactPeople()->create($validated);

        ActivityLog::record(
            'client.contact_added',
            "Added contact “{$contact->contact_person}” to client “{$client->client_name}”",
            $client,
            ['contact' => $validated],
            $client->client_name,
        );

        return response()->json($contact);
    }
}