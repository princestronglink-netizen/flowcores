<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    public function run(): void
    {
        User::factory()->create([
            'name' => 'Test User',
            'email' => 'test@example.com',
        ]);

        $this->call([
            PipelineStageSeeder::class,
            PermissionSeeder::class,     
            RolePermissionSeeder::class,
            SuperAdminSeeder::class,    
            ResetPasswordPermissionSeeder::class, 
            EquipmentStagePermissionsSeeder::class,
        ]);
    }
}