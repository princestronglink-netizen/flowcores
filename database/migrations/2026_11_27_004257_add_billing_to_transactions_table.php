<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('transactions', function (Blueprint $table) {
            // billed_on empty = not billed yet.
            $table->date('billed_on')->nullable()->index();
            $table->foreignId('billed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('billing_reference', 100)->nullable(); // invoice / billing statement no.
            $table->string('billing_note', 1000)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('transactions', function (Blueprint $table) {
            $table->dropConstrainedForeignId('billed_by');
            $table->dropIndex(['billed_on']);
            $table->dropColumn(['billed_on', 'billing_reference', 'billing_note']);
        });
    }
};
