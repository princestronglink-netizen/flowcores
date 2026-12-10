<?php

namespace Database\Seeders;

use App\Models\PipelineStage;
use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\PermissionRegistrar;

class PermissionSeeder extends Seeder
{
    public function run(): void
    {
        $registrar = app(PermissionRegistrar::class);
        $registrar->forgetCachedPermissions();

        $names = [
            'pipeline.view',
            'pipeline.manage',
            'amounts.view',
            'roles.manage',

            // Users: manage / reset passwords / touch admin accounts / send credentials.
            'users.manage',
            'users.reset_password',
            'users.manage_admins',
            'users.send_credentials',

            // Delivery receipts: see the list / create, confirm and cancel DRs / record returns.
            'delivery.view',
            'delivery.record',
            'delivery.return',

            // Who may close a deal as Done (won) or Lost.
            'deal.won',
            'deal.lost',

            // Quotations: see the list and print (prices print blank without amounts.view) / edit and restore versions / delete.
            'quotation.view',
            'quotation.edit',
            'quotation.delete',

            // Client POs: see the list / edit and cancel / confirm / delete.
            'client_po.view',
            'client_po.edit',
            'client_po.confirm',
            'client_po.delete',

            // Transactions: see the list / create / edit / delete.
            'transaction.view',
            'transaction.create',
            'transaction.edit',
            'transaction.delete',

            // Clients: see the list / create / edit / delete.
            'client.view',
            'client.create',
            'client.edit',
            'client.delete',

            // Items: see the list / create / edit / delete.
            'item.view',
            'item.create',
            'item.edit',
            'item.delete',

            // Categories: see the list / create / edit / delete.
            'category.view',
            'category.create',
            'category.edit',
            'category.delete',

            // Stock: see the ledger / receive stock / adjust stock.
            'stock.ledger',
            'stock.in',
            'stock.adjust',

            // Buying prices: see the tracker and history / set a new price by hand.
            'price.view',
            'price.edit',

            // Stock reports: view on screen / download CSV and print.
            'report.view',
            'report.export',

            // Activity log
            'activity.view',

            // Billing: mark won deals as billed to the client.
            'billing.mark',

            // Equipment: see the list / create / edit / delete / request, complete and cancel pull-outs.
            'equipment.view',
            'equipment.create',
            'equipment.edit',
            'equipment.delete',
            'equipment.pullout',
            'equipment.ledger',
        ];

        foreach ($names as $name) {
            Permission::findOrCreate($name, 'web');
        }

        // One permission per pipeline stage that already exists.
        PipelineStage::all()->each(
            fn ($stage) => Permission::findOrCreate($stage->permissionName(), 'web')
        );

        $registrar->forgetCachedPermissions();
    }
}