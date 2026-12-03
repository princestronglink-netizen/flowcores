<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private array $tables = ['transactions', 'client_purchase_orders'];

    // column => referenced table
    private array $keys = [
        'client_id'                => 'clients',
        'client_contact_person_id' => 'client_contact_people',
    ];

    /**
     * Run the migrations.
     */
    public function up(): void
    {
        $this->rebuildForeignKeys(restrict: true);
    }

    /**
     * Reverse the migrations.
     * Removes the "restrict" rule but keeps plain foreign keys.
     * It does NOT bring back cascade delete, so rolling back cannot cascade-delete transactions.
     */
    public function down(): void
    {
        $this->rebuildForeignKeys(restrict: false);
    }

    private function rebuildForeignKeys(bool $restrict): void
    {
        foreach ($this->tables as $tableName) {
            foreach ($this->keys as $column => $referencedTable) {
                // Drop the old foreign key only if it exists
                $existing = collect(Schema::getForeignKeys($tableName))
                    ->first(fn ($key) => $key['columns'] === [$column]);

                if ($existing) {
                    Schema::table($tableName, function (Blueprint $table) use ($existing) {
                        $table->dropForeign($existing['name']);
                    });
                }

                Schema::table($tableName, function (Blueprint $table) use ($column, $referencedTable, $restrict) {
                    $foreign = $table->foreign($column)->references('id')->on($referencedTable);

                    if ($restrict) {
                        $foreign->restrictOnDelete();
                    }
                });
            }
        }
    }
};