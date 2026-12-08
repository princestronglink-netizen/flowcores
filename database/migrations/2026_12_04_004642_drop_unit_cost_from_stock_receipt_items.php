<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Receipt lines no longer store a cost. Safe to run even if the column is already gone.
        if (Schema::hasColumn('stock_receipt_items', 'unit_cost')) {
            Schema::table('stock_receipt_items', function (Blueprint $table) {
                $table->dropColumn('unit_cost');
            });
        }
    }

    public function down(): void
    {
        if (! Schema::hasColumn('stock_receipt_items', 'unit_cost')) {
            Schema::table('stock_receipt_items', function (Blueprint $table) {
                $table->decimal('unit_cost', 12, 2)->nullable()->after('quantity');
            });
        }
    }
};