<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('equipment', function (Blueprint $t) {
            $t->dropUnique(['equipment_code']);
            $t->dropColumn('equipment_code');
        });
    }

    public function down(): void
    {
        Schema::table('equipment', function (Blueprint $t) {
            $t->string('equipment_code')->nullable()->unique();
        });
    }
};