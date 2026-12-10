<?php

// database/migrations/xxxx_add_variant_name_to_transaction_items.php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        if (! Schema::hasColumn('transaction_items', 'variant_name')) {
            Schema::table('transaction_items', function (Blueprint $t) {
                $t->string('variant_name', 255)->nullable()->after('brand_name');
            });
        }

        // Backfill existing lines from the live variant (same text as ItemVariant::label).
        DB::table('transaction_items as ti')
            ->join('item_variants as v', 'v.id', '=', 'ti.item_variant_id')
            ->whereNull('ti.variant_name')
            ->orderBy('ti.id')
            ->select('ti.id', 'v.variation', 'v.size', 'v.unit_of_measure')
            ->chunk(500, function ($rows) {
                foreach ($rows as $r) {
                    $spec  = trim(trim((string) $r->size) . ' ' . trim((string) $r->unit_of_measure));
                    $label = trim(implode(' · ', array_filter([trim((string) $r->variation), $spec])));

                    if ($label !== '') {
                        DB::table('transaction_items')->where('id', $r->id)->update(['variant_name' => $label]);
                    }
                }
            });
    }

    public function down(): void
    {
        Schema::table('transaction_items', fn (Blueprint $t) => $t->dropColumn('variant_name'));
    }
};
