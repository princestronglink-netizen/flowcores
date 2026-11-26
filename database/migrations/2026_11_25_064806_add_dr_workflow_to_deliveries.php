<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('deliveries', function (Blueprint $table) {
            // pending = DR issued, not signed yet, stock NOT deducted
            // delivered = signed copy uploaded, stock deducted (all old rows stay "delivered")
            // cancelled = voided DR (its number is never reused)
            $table->string('status', 20)->default('delivered')->after('is_return')->index();
            $table->unsignedBigInteger('dr_series')->nullable()->unique()->after('dr_number');
            $table->timestamp('confirmed_at')->nullable();
            $table->foreignId('confirmed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('cancelled_at')->nullable();
        });

        Schema::create('dr_counters', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('last_number');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('dr_counters');

        Schema::table('deliveries', function (Blueprint $table) {
            $table->dropConstrainedForeignId('confirmed_by');
            $table->dropColumn(['status', 'dr_series', 'confirmed_at', 'cancelled_at']);
        });
    }
};
