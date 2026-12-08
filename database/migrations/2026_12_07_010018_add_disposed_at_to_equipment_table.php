<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Save as database/migrations/2026_12_07_000000_add_disposed_at_to_equipment_table.php
// then run: php artisan migrate
//
// ALSO change app/Models/Equipment.php:
//   1. add 'disposed_at' to $fillable
//   2. add to $casts:  'disposed_at' => 'datetime',
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('equipment', function (Blueprint $table) {
            $table->timestamp('disposed_at')->nullable()->after('pulled_out_at')->index();
        });
    }

    public function down(): void
    {
        Schema::table('equipment', function (Blueprint $table) {
            $table->dropColumn('disposed_at');
        });
    }
};