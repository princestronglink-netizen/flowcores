<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Concerns\ResolvesPerPage;
use App\Models\ActivityLog;
use App\Models\Client;
use App\Models\ClientContactPerson;
use App\Models\ItemVariant;
use App\Models\Transaction;
use App\Models\TransactionVersion;
use Illuminate\Http\Request;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
use Inertia\Inertia;

/**
 * The quotation is a document of the transaction. There is nothing to create or edit here:
 * editing happens in the transaction form, this controller lists, prints and restores.
 *
 * The quotation can be edited / restored until a client PO is confirmed.
 * CONFIRMED CLIENT PO: the quotation is locked. The list marks those rows (po_confirmed)
 * and restore() refuses them.
 *
 * AMOUNTS: without amounts.view the quotation can still be listed and printed, but every price,
 * total and percentage is removed on the server (so it is blank on screen AND on paper).
 *
 * ACTIVITY LOG: restores and prints of the current quotation are logged.
 */
class TransactionQuotationController extends Controller
{
    use ResolvesPerPage;

    /** Totals / percentages that must never reach a user without amounts.view. */
    private const HIDDEN_TOTALS = [
        'amount', 'subtotal', 'markup_percent', 'markup_amount',
        'vat_percent', 'vat_amount', 'total',
    ];

    /** Per-line prices. */
    private const HIDDEN_ITEM_FIELDS = ['unit_price', 'subtotal', 'line_total'];

    /** Every transaction that has been issued a quotation number. */
    public function index(Request $request)
    {
        $search  = trim($request->string('search')->toString());
        $perPage = $this->perPage($request);

        $quotations = Transaction::with(['client', 'contactPerson', 'items.variant', 'stage'])
            // po_confirmed = true when the transaction has a confirmed client PO (quotation is locked).
            ->withExists([
                'clientPurchaseOrders as po_confirmed' => fn ($q) => $q->where('status', 'confirmed'),
            ])
            ->whereNotNull('quotation_number')
            ->when($search !== '', function ($q) use ($search) {
                $like = '%' . addcslashes($search, '%_\\') . '%';

                $q->where(function ($q) use ($like) {
                    $q->where('quotation_number', 'like', $like)
                        ->orWhere('name', 'like', $like)
                        ->orWhere('prepared_by', 'like', $like)
                        ->orWhereHas('client', fn ($c) => $c->where('client_name', 'like', $like))
                        ->orWhereHas('contactPerson', fn ($c) => $c->where('contact_person', 'like', $like))
                        ->orWhere('snap_client_name', 'like', $like)
                        ->orWhere('snap_contact_person', 'like', $like)
                        ->orWhereHas('stage', fn ($s) => $s->where('stage_name', 'like', $like));
                });
            })
            ->latest('quotation_issued_at')
            ->latest('id')
            ->paginate($perPage)
            ->withQueryString();

        // No amounts.view = the prices never leave the server.
        if (! $request->user()->can('amounts.view')) {
            $quotations->getCollection()->each(function ($t) {
                $t->makeHidden(self::HIDDEN_TOTALS);
                $t->items->each->makeHidden(self::HIDDEN_ITEM_FIELDS);
            });
        }

        return Inertia::render('Quotation/Index', [
            'quotations' => $quotations,
            'filters'    => ['search' => $search, 'per_page' => $perPage],
            // Lets the page tell "no quotations at all" apart from "no search match".
            'hasAny'     => Transaction::whereNotNull('quotation_number')->exists(),
        ]);
    }

    /** Printable / PDF-able view of the current version. */
    public function print(Request $request, Transaction $transaction)
    {
        abort_unless($transaction->hasQuotation(), 404);

        $doc = $transaction->quotationDocument();

        // Add the variant text and the unit of measure to every line.
        $doc = $this->withVariantDetails($doc);

        // Remarks come from the document when it has them, otherwise from the transaction itself.
        $remarks = collect([data_get($doc, 'remarks'), data_get($doc, 'note'), $transaction->remarks])
            ->first(fn ($v) => filled($v));

        // Useful for tracing who looked at the prices.
        ActivityLog::record(
            'quotation.printed',
            "Opened quotation {$transaction->quotation_number} for printing",
            $transaction,
            [],
            $transaction->name,
        );

        $canViewAmounts = $request->user()->can('amounts.view');

        $quotation = $this->withPricing(
            $doc,
            (float) $transaction->markup_percent,
            (float) $transaction->vat_percent,
            [
                'remarks'              => $remarks,
                'prepared_by'          => $transaction->prepared_by,
                'prepared_by_position' => $transaction->prepared_by_position,
            ],
        );

        return Inertia::render('Quotation/Print', [
            // Strip AFTER withPricing(), because that is what adds markup_percent / vat_percent.
            'quotation'      => $canViewAmounts ? $quotation : $this->withoutAmounts($quotation),
            'canViewAmounts' => $canViewAmounts,
        ]);
    }

    /** Printable view of an older version, rebuilt from its stored snapshot. */
    public function printVersion(Request $request, Transaction $transaction, TransactionVersion $version)
    {
        abort_unless($version->transaction_id === $transaction->id, 404);

        $s = $version->snapshot;

        $canViewAmounts = $request->user()->can('amounts.view');

        // Versions saved before markup/VAT existed were priced without them, so they print as 0.
        // Versions saved before "prepared by" existed fall back to the current values.
        // Old snapshots stored remarks under "note".
        $quotation = $this->withPricing(
            $this->withVariantDetails($transaction->versionDocument($version)),
            (float) ($s['markup_percent'] ?? 0),
            (float) ($s['vat_percent'] ?? 0),
            [
                'remarks'              => $s['remarks'] ?? $s['note'] ?? null,
                'prepared_by'          => $s['prepared_by'] ?? $transaction->prepared_by,
                'prepared_by_position' => $s['prepared_by_position'] ?? $transaction->prepared_by_position,
            ],
        );

        return Inertia::render('Quotation/Print', [
            'quotation'      => $canViewAmounts ? $quotation : $this->withoutAmounts($quotation),
            'canViewAmounts' => $canViewAmounts,
        ]);
    }

    /**
     * Go back to an older version. Nothing is deleted or rewritten: the old content is copied
     * into a NEW version on top (restoring -1 while at -3 creates -4 with the content of -1),
     * so the history stays intact and the restore itself can be undone the same way.
     *
     * Allowed until the client PO is confirmed (or goods are delivered, which lock the items).
     */
    public function restore(Transaction $transaction, TransactionVersion $version)
    {
        abort_unless($version->transaction_id === $transaction->id, 404);

        // A confirmed client PO freezes the quotation for good.
        if ($transaction->clientPurchaseOrders()->where('status', 'confirmed')->exists()) {
            return back()->withErrors(['restore' => 'The client purchase order is confirmed, so the quotation can no longer be changed.']);
        }

        if ($transaction->deliveries()->exists()) {
            return back()->withErrors(['restore' => 'Items are locked because goods were delivered, so an older version cannot be restored.']);
        }

        $s = $version->snapshot;

        // The things the old version points to must still exist.
        if (! Client::whereKey($s['client_id'] ?? null)->exists()
            || ! ClientContactPerson::whereKey($s['client_contact_person_id'] ?? null)->exists()) {
            return back()->withErrors(['restore' => 'The client or contact person of that version no longer exists.']);
        }

        $variantIds = collect($s['items'] ?? [])->pluck('item_variant_id')->unique();
        if ($variantIds->isEmpty()
            || ItemVariant::whereIn('id', $variantIds)->count() !== $variantIds->count()) {
            return back()->withErrors(['restore' => 'One or more items of that version no longer exist, so it cannot be restored.']);
        }

        $rows = collect($s['items'])->map(fn ($i) => [
            'item_variant_id' => $i['item_variant_id'],
            'item_name'       => $i['item_name'],
            'brand_name'      => $i['brand_name'],
            'variant_name'    => $i['variant_name'] ?? null,
            'quantity'        => $i['quantity'],
            'unit_price'      => $i['unit_price'],
        ])->all();

        $fields = [
            'name'                     => $s['subject'],
            'client_id'                => $s['client_id'],
            'client_contact_person_id' => $s['client_contact_person_id'],
            // Old snapshots stored remarks under "note".
            'remarks'                  => $s['remarks'] ?? $s['note'] ?? null,
            'prepared_by'              => $s['prepared_by'] ?? $transaction->prepared_by,
            'prepared_by_position'     => $s['prepared_by_position'] ?? $transaction->prepared_by_position,
            // Old snapshots have no markup/VAT: they were priced without them.
            'markup_percent'           => $s['markup_percent'] ?? 0,
            'vat_percent'              => $s['vat_percent'] ?? 0,
        ];

        if (! $transaction->saveEdit($fields, $rows, auth()->id())) {
            return back()->withErrors(['restore' => 'The current version is already identical to that one.']);
        }

        // Keep the stored amount equal to items + markup + VAT.
        $transaction->refresh()->syncAmount();

        // Keep any DRAFT client PO in step with the restored quotation (confirmed POs are untouched).
        $transaction->clientPurchaseOrders()->where('status', 'draft')->get()
            ->each->syncFromTransaction();

        ActivityLog::record(
            'quotation.restored',
            "Restored an older quotation version on “{$transaction->name}” (now {$transaction->quotation_number})",
            $transaction,
            ['restored_version' => $version->version, 'quotation_number' => $transaction->quotation_number],
            $transaction->name,
        );

        return redirect()->route('transactions.edit', array_filter([
            'transaction' => $transaction->id,
            'from'        => request()->query('from'),
        ]));
    }

    /**
     * Give every print line its unit of measure ("uom") and its variation + size ("variant_text"),
     * looked up from item_variant_id. This also fixes old versions and lines saved without them.
     * Works for array documents (old versions) and model documents (current version).
     */
    private function withVariantDetails(mixed $doc): mixed
    {
        $items = is_array($doc) ? ($doc['items'] ?? []) : ($doc->items ?? []);

        $ids = collect($items)->map(fn ($i) => data_get($i, 'item_variant_id'))->filter()->unique();

        if ($ids->isEmpty()) {
            return $doc;
        }

        $variants = ItemVariant::whereIn('id', $ids)->get()->keyBy('id');

        $extra = function ($i) use ($variants) {
            $v = $variants->get(data_get($i, 'item_variant_id'));

            $text = $v
                ? trim(implode(' · ', array_filter([trim((string) $v->variation), trim((string) $v->size)])))
                : '';

            return [
                'uom'          => data_get($i, 'uom') ?: ($v?->unit_of_measure ?: null),
                'variant_text' => $text !== '' ? $text : null,
            ];
        };

        if (is_array($doc)) {
            $doc['items'] = collect($items)
                ->map(fn ($i) => array_merge((array) $i, $extra($i)))
                ->values()
                ->all();

            return $doc;
        }

        collect($items)->each(function ($item) use ($extra) {
            if (is_object($item) && method_exists($item, 'setAttribute')) {
                foreach ($extra($item) as $key => $value) {
                    $item->setAttribute($key, $value);
                }
            }
        });

        return $doc;
    }

    /** Add markup/VAT (and any extra print fields) to the print data, whether the document is an array or a model. */
    private function withPricing(mixed $doc, float $markup, float $vat, array $extra = []): mixed
    {
        $extra = ['markup_percent' => $markup, 'vat_percent' => $vat] + $extra;

        if (is_array($doc)) {
            return array_merge($doc, $extra);
        }

        foreach ($extra as $key => $value) {
            $doc->{$key} = $value;
        }

        return $doc;
    }

    /**
     * Remove every price, total and percentage from the print data (array or model),
     * so users without amounts.view never receive them.
     */
    private function withoutAmounts(mixed $doc): mixed
    {
        if (is_array($doc)) {
            $doc = Arr::except($doc, self::HIDDEN_TOTALS);

            $doc['items'] = collect($doc['items'] ?? [])
                ->map(fn ($item) => Arr::except((array) $item, self::HIDDEN_ITEM_FIELDS))
                ->values()
                ->all();

            return $doc;
        }

        // Eloquent model (current version).
        $doc->makeHidden(self::HIDDEN_TOTALS);

        $items = $doc->items ?? null;

        if ($items instanceof Collection) {
            $items->each(fn ($item) => is_object($item) && method_exists($item, 'makeHidden')
                ? $item->makeHidden(self::HIDDEN_ITEM_FIELDS)
                : null);
        }

        return $doc;
    }
}