<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['transactions', 'client_purchase_orders'] as $name) {
            foreach (Schema::getForeignKeys($name) as $key) {
                if (in_array($key['columns'], [['client_id'], ['client_contact_person_id']], true)) {
                    Schema::table($name, fn (Blueprint $table) => $table->dropForeign($key['name']));
                }
            }
        }
    }

    public function down(): void
    {
        // Left empty: some records may point to deleted clients.
    }
};