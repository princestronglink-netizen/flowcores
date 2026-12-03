<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private array $tables = ['transactions', 'client_purchase_orders'];

    private array $columns = [
        'snap_client_name', 'snap_client_address',
        'snap_contact_person', 'snap_contact_number', 'snap_contact_email',
    ];

    public function up(): void
    {
        foreach ($this->tables as $name) {
            Schema::table($name, function (Blueprint $table) {
                foreach ($this->columns as $column) {
                    $table->text($column)->nullable();
                }
            });

            // Copy the current client info into old records
            DB::table($name)->orderBy('id')->chunkById(200, function ($rows) use ($name) {
                foreach ($rows as $row) {
                    $client  = DB::table('clients')->find($row->client_id);
                    $contact = DB::table('client_contact_people')->find($row->client_contact_person_id);

                    DB::table($name)->where('id', $row->id)->update([
                        'snap_client_name'    => $client?->client_name,
                        'snap_client_address' => $client?->address,
                        'snap_contact_person' => $contact?->contact_person,
                        'snap_contact_number' => $contact?->contact_number,
                        'snap_contact_email'  => $contact?->email,
                    ]);
                }
            });
        }
    }

    public function down(): void
    {
        foreach ($this->tables as $name) {
            Schema::table($name, fn (Blueprint $table) => $table->dropColumn($this->columns));
        }
    }
};