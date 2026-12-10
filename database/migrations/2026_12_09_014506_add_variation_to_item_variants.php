<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('item_variants', function (Blueprint $t) {
            // NOT NULL + '' = "no variation". A nullable column would break the unique index,
            // because MySQL treats every NULL as different.
            $t->string('variation', 100)->default('')->after('item_brand_id');
        });

        // If you already have a unique index on (item_brand_id, unit_of_measure, size), drop it first.
        // Check its real name with: SHOW INDEX FROM item_variants;
        // Schema::table('item_variants', fn (Blueprint $t) => $t->dropUnique(['item_brand_id', 'unit_of_measure', 'size']));

        Schema::table('item_variants', function (Blueprint $t) {
            // Same brand + variation + size + unit = the same SKU.
            // (A NULL size is still treated as "different" by MySQL; the form saves '' or a value, the importer saves a value.)
            $t->unique(['item_brand_id', 'variation', 'size', 'unit_of_measure'], 'item_variants_sku_unique');
        });
    }

    public function down(): void
    {
        Schema::table('item_variants', function (Blueprint $t) {
            $t->dropUnique('item_variants_sku_unique');
            $t->dropColumn('variation');
        });
    }
};
