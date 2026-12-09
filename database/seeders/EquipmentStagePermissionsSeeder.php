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
        $guard = 'web'; // use your guard name if it is not "web"

        app(PermissionRegistrar::class)->forgetCachedPermissions();

        // 1) Create the permissions and keep the model objects.
        $perms = collect(['stock', 'client', 'needs', 'service', 'disposal', 'disposed'])
            ->map(fn ($c) => Permission::findOrCreate("equipment.stage.{$c}.move", $guard));

        app(PermissionRegistrar::class)->forgetCachedPermissions();

        // 2) Who gets what. Edit this list. Roles that do not exist are skipped.
        $grants = [
            'super_admin' => $perms->all(),
            // 'warehouse' => $perms->whereIn('name', [
            //     'equipment.stage.stock.move',
            //     'equipment.stage.client.move',
            //     'equipment.stage.needs.move',
            // ])->all(),
        ];

        foreach ($grants as $roleName => $list) {
            Role::where('name', $roleName)->where('guard_name', $guard)->first()
                ?->givePermissionTo($list);
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
}