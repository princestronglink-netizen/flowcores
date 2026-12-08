<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * Creates one "may move equipment INTO this column" permission per board column,
 * like the pipeline's stage.{code}.move. Run: php artisan db:seed --class=EquipmentStagePermissionsSeeder
 */
class EquipmentStagePermissionsSeeder extends Seeder
{
    public function run(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        $names = collect(['stock', 'client', 'needs', 'service', 'disposal', 'disposed'])
            ->map(fn ($c) => "equipment.stage.{$c}.move");

        foreach ($names as $name) {
            Permission::findOrCreate($name, 'web'); // use your guard name if it is not "web"
        }

        // Who gets what. Edit this list. Roles that do not exist are skipped.
        $grants = [
            'super_admin' => $names->all(),
            // 'warehouse' => ['equipment.stage.stock.move', 'equipment.stage.client.move', 'equipment.stage.needs.move'],
        ];

        foreach ($grants as $role => $perms) {
            Role::where('name', $role)->first()?->givePermissionTo($perms);
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
}