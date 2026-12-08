<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('equipment', function (Blueprint $t) {
            $t->id();
            $t->string('equipment_code')->unique();
            $t->string('name');
            $t->string('brand')->nullable();
            $t->string('model')->nullable();
            $t->string('serial_number')->nullable()->index();

            // new | service_unit | for_disposal
            $t->string('condition')->default('new')->index();

            // warehouse | client_site | service_center | other
            $t->string('location_type')->default('warehouse')->index();
            $t->foreignId('client_id')->nullable()->constrained()->nullOnDelete();
            $t->string('location_detail')->nullable();

            // none | for_pull_out | pulled_out
            $t->string('pull_out_status')->default('none')->index();
            $t->string('pull_out_reason')->nullable();
            $t->date('pull_out_due_date')->nullable();
            $t->timestamp('pulled_out_at')->nullable();

            $t->text('remarks')->nullable();
            $t->timestamps();
        });

        Schema::create('equipment_logs', function (Blueprint $t) {
            $t->id();
            $t->foreignId('equipment_id')->constrained('equipment')->cascadeOnDelete();
            $t->string('event');               // created | condition | location | pull_out_requested | pulled_out | pull_out_cancelled
            $t->string('from_value')->nullable();
            $t->string('to_value')->nullable();
            $t->string('note')->nullable();
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('equipment_logs');
        Schema::dropIfExists('equipment');
    }
};