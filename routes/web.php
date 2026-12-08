<?php

use App\Http\Controllers\ClientController;
use App\Http\Controllers\ClientPurchaseOrderController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\DeliveryController;
use App\Http\Controllers\ItemCategoryController;
use App\Http\Controllers\ItemController;
use App\Http\Controllers\PipelineController;
use App\Http\Controllers\RolePermissionController;
use App\Http\Controllers\StockAdjustController;
use App\Http\Controllers\StockInController;
use App\Http\Controllers\StockMovementController;
use App\Http\Controllers\TransactionBillingController;
use App\Http\Controllers\TransactionController;
use App\Http\Controllers\TransactionQuotationController;
use App\Http\Controllers\UserController;
use App\Http\Controllers\ActivityLogController;
use App\Http\Controllers\DeliveryReceiptController;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\ItemPriceController;
use App\Http\Controllers\StockReportController;
use App\Http\Controllers\EquipmentController;
use App\Http\Controllers\EquipmentListController;
use App\Http\Controllers\EquipmentLedgerController;

Route::middleware(['auth'])->group(function () {

    // ---- Dashboard lives at "/" (Pages/Dashboard.jsx) ----
    Route::get('/', [DashboardController::class, 'index'])->name('dashboard');
    Route::get('/profile', fn () => Inertia::render('Profile/Edit'))->name('profile.edit');

    // ---- Transactions ----
    Route::resource('transactions', TransactionController::class)->except(['show']);

    // Done deal: quotation vs client PO vs delivered vs DR files (only for won transactions).
    Route::get('transactions/{transaction}/cross-check', [TransactionController::class, 'crossCheck'])
        ->name('transactions.crossCheck');

    // Per-stage permission is checked inside updateStage() through TransactionPolicy::moveToStage.
    Route::patch('transactions/{transaction}/stage', [TransactionController::class, 'updateStage'])
        ->name('transactions.updateStage');
    Route::patch('transactions/{transaction}/status', [TransactionController::class, 'updateStatus'])
        ->name('transactions.updateStatus');

    // Mark a won deal as billed to the client (or correct / undo it). Needs billing.mark.
    Route::put('transactions/{transaction}/billing', [TransactionBillingController::class, 'update'])
        ->name('transactions.billing.update');
    Route::delete('transactions/{transaction}/billing', [TransactionBillingController::class, 'destroy'])
        ->name('transactions.billing.destroy');

    // ---- Quotations: a document of the transaction (issued by the pipeline, edited in the transaction) ----
    // Permissions are checked here with route middleware (TransactionPolicy):
    //   index         -> viewQuotations (quotation.view)
    //   print         -> printQuotation (quotation.view)
    //   printVersion  -> printQuotation (quotation.view)
    //   restore       -> editQuotation  (quotation.edit)
    // amounts.view is NOT required to print: without it the sheet prints with every price,
    // total and percentage blank (TransactionQuotationController removes them on the server).
    Route::get('quotations', [TransactionQuotationController::class, 'index'])
        ->middleware('can:viewQuotations,App\Models\Transaction')
        ->name('quotations.index');
    Route::get('transactions/{transaction}/quotation/print', [TransactionQuotationController::class, 'print'])
        ->middleware('can:printQuotation,transaction')
        ->name('transactions.quotation.print');
    // Print an older version (rebuilt from its stored snapshot).
    Route::get('transactions/{transaction}/versions/{version}/print', [TransactionQuotationController::class, 'printVersion'])
        ->middleware('can:printQuotation,transaction')
        ->name('transactions.versions.print');
    // Go back to an older version (copies it into a new version, history is kept).
    Route::post('transactions/{transaction}/versions/{version}/restore', [TransactionQuotationController::class, 'restore'])
        ->middleware('can:editQuotation,transaction')
        ->name('transactions.versions.restore');

    // ---- Client purchase orders (created by the pipeline, so no create/store) ----
    // No edit/update: a draft follows the quotation and a confirmed PO is frozen.
    Route::resource('client-purchase-orders', ClientPurchaseOrderController::class)->only(['index', 'destroy']);
    Route::post('client-purchase-orders/{client_purchase_order}/confirm', [ClientPurchaseOrderController::class, 'confirm'])
        ->name('client-purchase-orders.confirm');
    Route::patch('client-purchase-orders/{client_purchase_order}/cancel', [ClientPurchaseOrderController::class, 'cancel'])
        ->name('client-purchase-orders.cancel');

    // ---- Deliveries (add Gate::denies('recordDelivery', $transaction) inside store() and returnItems()) ----
    Route::post('transactions/{transaction}/deliveries', [DeliveryController::class, 'store'])
        ->name('transactions.deliveries.store');
    Route::post('transactions/{transaction}/deliveries/return', [DeliveryController::class, 'returnItems'])
        ->name('transactions.deliveries.return');
    // DR softcopy (private file, only served to logged-in users)
    Route::get('deliveries/{delivery}/dr-file', [DeliveryController::class, 'drFile'])
        ->name('deliveries.dr-file');
    Route::post('deliveries/{delivery}/upload-file', [DeliveryController::class, 'uploadFile'])->name('deliveries.upload-file');

    // ---- Quick-create endpoints used inside forms ----
    Route::post('clients/quick-create', [ClientController::class, 'quickStore'])->name('clients.quickStore');
    Route::post('clients/{client}/contacts/quick-create', [ClientController::class, 'quickStoreContact'])
        ->name('clients.quickStoreContact');
    Route::post('categories/quick-create', [ItemCategoryController::class, 'quickStore'])
        ->name('categories.quickStore');

    // ---- Pipeline: every route goes through PipelinePolicy (admin always passes via Gate::before) ----
    Route::get('pipelines', [PipelineController::class, 'index'])
        ->middleware('can:viewAny,App\Models\Pipeline')
        ->name('pipelines.index');

    Route::post('pipelines', [PipelineController::class, 'store'])
        ->middleware('can:create,App\Models\Pipeline')
        ->name('pipelines.store');

    Route::put('pipelines/{pipeline}', [PipelineController::class, 'update'])
        ->middleware('can:update,pipeline')
        ->name('pipelines.update');

    // ---- Roles & permissions: admin, or any role with "Manage roles" ----
    Route::middleware('can:roles.manage')->group(function () {
        Route::get('roles', [RolePermissionController::class, 'index'])->name('roles.index');
        Route::post('roles', [RolePermissionController::class, 'store'])->name('roles.store');
        Route::put('roles/{role}', [RolePermissionController::class, 'update'])->name('roles.update');
        Route::delete('roles/{role}', [RolePermissionController::class, 'destroy'])->name('roles.destroy');
    });

    // ---- Users: admin, or any role with "Manage users" ----
    Route::middleware('can:users.manage')->group(function () {
        Route::get('users', [UserController::class, 'index'])->name('users.index');
        Route::post('users', [UserController::class, 'store'])->name('users.store');
        Route::put('users/{user}', [UserController::class, 'update'])->name('users.update');
        Route::delete('users/{user}', [UserController::class, 'destroy'])->name('users.destroy');
        Route::post('users/{user}/reset-password', [UserController::class, 'resetPassword'])->name('users.reset-password');
        Route::post('users/{user}/send-credentials', [UserController::class, 'sendCredentials'])->name('users.send-credentials');
    });

    // ---- Clients ----
    Route::resource('clients', ClientController::class);

    // ---- Items, categories, stock ----
    Route::resource('items', ItemController::class)->except(['show']);

    Route::resource('categories', ItemCategoryController::class)
        ->only(['index', 'store', 'update', 'destroy'])
        ->parameters(['categories' => 'category']);

    // ---- Stock in (receiving) ----
    Route::get('stock-in', [StockInController::class, 'index'])->name('stock-in.index');
    Route::post('stock-in', [StockInController::class, 'store'])->name('stock-in.store');

    Route::get('item-prices', [ItemPriceController::class, 'index'])->name('item-prices.index');
    Route::get('item-prices/{variant}/history', [ItemPriceController::class, 'history'])->name('item-prices.history');
    Route::put('item-prices/{variant}', [ItemPriceController::class, 'update'])->name('item-prices.update');

    // ---- Stock adjust (bulk +/- corrections: miscount, damage found in a count, etc.) ----
    Route::get('stock-adjust', [StockAdjustController::class, 'index'])->name('stock-adjust.index');
    Route::post('stock-adjust', [StockAdjustController::class, 'store'])->name('stock-adjust.store');

    // ---- Ledger ----
    Route::get('stock-movements', [StockMovementController::class, 'index'])->name('stock-movements.index');

    // ---- Stock reports (StockReportPolicy, checked in the controller) ----
    Route::get('reports/stock', [StockReportController::class, 'index'])->name('reports.stock.index');
    Route::get('reports/stock/export', [StockReportController::class, 'export'])->name('reports.stock.export');
    Route::get('reports/stock/print', [StockReportController::class, 'print'])->name('reports.stock.print');

    // ---- Activity Logs ----
    Route::get('activity-logs', [ActivityLogController::class, 'index'])->name('activity-logs.index');

    // ---- Delivery Receipts ----
    Route::get('delivery-receipts', [DeliveryReceiptController::class, 'index'])->name('delivery-receipts.index');
    Route::get('deliveries/{delivery}/print', [DeliveryReceiptController::class, 'print'])->name('deliveries.print');
    Route::post('deliveries/{delivery}/confirm', [DeliveryController::class, 'confirm'])->name('deliveries.confirm');
    Route::post('deliveries/{delivery}/cancel', [DeliveryController::class, 'cancel'])->name('deliveries.cancel');

    // ---- Notification bell ----
    Route::get('notifications', [NotificationController::class, 'index'])->name('notifications.index');
    Route::post('notifications/read-all', [NotificationController::class, 'readAll'])->name('notifications.readAll');
    Route::post('notifications/{id}/read', [NotificationController::class, 'read'])->name('notifications.read');

    // ---- Equipment (EquipmentPolicy, checked in the controller) ----
    Route::get('equipment', [EquipmentController::class, 'index'])->name('equipment.index');
    Route::post('equipment', [EquipmentController::class, 'store'])->name('equipment.store');
    Route::put('equipment/{equipment}', [EquipmentController::class, 'update'])->name('equipment.update');
    Route::delete('equipment/{equipment}', [EquipmentController::class, 'destroy'])->name('equipment.destroy');
    Route::get('equipment/{equipment}/history', [EquipmentController::class, 'history'])->name('equipment.history');

    Route::post('equipment/{equipment}/issue', [EquipmentController::class, 'issueToSite'])->name('equipment.issue');
    Route::post('equipment/{equipment}/transfer', [EquipmentController::class, 'transfer'])->name('equipment.transfer');
    Route::post('equipment/{equipment}/dispose', [EquipmentController::class, 'dispose'])->name('equipment.dispose');

    Route::post('equipment/{equipment}/pull-out/request', [EquipmentController::class, 'requestPullOut'])->name('equipment.pullout.request');
    Route::put('equipment/{equipment}/pull-out', [EquipmentController::class, 'updatePullOut'])->name('equipment.pullout.update');
    Route::post('equipment/{equipment}/pull-out/complete', [EquipmentController::class, 'completePullOut'])->name('equipment.pullout.complete');
    Route::post('equipment/{equipment}/pull-out/cancel', [EquipmentController::class, 'cancelPullOut'])->name('equipment.pullout.cancel');

    Route::get('equipment-list', [EquipmentListController::class, 'index'])->name('equipment-list.index');
    Route::get('equipment-ledger', [EquipmentLedgerController::class, 'index'])->name('equipment-ledger.index');
});

// Login / logout routes. Uncomment if you use Breeze or Fortify and the file exists:
// require __DIR__.'/auth.php';
