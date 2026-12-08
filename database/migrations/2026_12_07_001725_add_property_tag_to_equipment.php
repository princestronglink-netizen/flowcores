<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('equipment', function (Blueprint $t) {
            $t->string('property_tag')->nullable()->unique()->after('id');
        });
    }

    public function down(): void
    {
        Schema::table('equipment', function (Blueprint $t) {
            $t->dropUnique(['property_tag']);
            $t->dropColumn('property_tag');
        });
    }
};