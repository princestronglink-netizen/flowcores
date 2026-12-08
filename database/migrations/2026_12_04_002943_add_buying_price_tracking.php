<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // What each unit cost on that receipt (the expense).
        Schema::table('stock_receipt_items', function (Blueprint $table) {
            $table->decimal('unit_cost', 12, 2)->nullable()->after('quantity');
        });

        // The ACTIVE buying price of a variant (null = never priced yet).
        Schema::table('item_variants', function (Blueprint $table) {
            $table->decimal('buying_price', 12, 2)->nullable()->after('stock');
        });

        // Every price a variant ever had. ended_at = null means "this is the active one".
        Schema::create('item_price_histories', function (Blueprint $table) {
            $table->id();
            $table->foreignId('item_variant_id')->constrained('item_variants')->cascadeOnDelete();
            $table->decimal('price', 12, 2);
            $table->timestamp('started_at');
            $table->timestamp('ended_at')->nullable();
            $table->string('source', 20)->default('manual'); // manual | stock_in
            $table->foreignId('stock_receipt_id')->nullable()->constrained('stock_receipts')->nullOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('note')->nullable();
            $table->timestamps();

            $table->index(['item_variant_id', 'ended_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('item_price_histories');

        Schema::table('item_variants', fn (Blueprint $t) => $t->dropColumn('buying_price'));
        Schema::table('stock_receipt_items', fn (Blueprint $t) => $t->dropColumn('unit_cost'));
    }
};