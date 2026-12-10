<?php

namespace App\Policies;

use App\Models\User;

class EquipmentPolicy
{
    /** Board columns that can be a drop target. Same codes as equipmentMeta.js. */
    public const COLUMNS = ['stock', 'client', 'needs', 'service', 'disposal', 'disposed'];

    /** equipment.stage.{column}.move  (like the pipeline's stage.{code}.move) */
    public static function permissionFor(string $column): string
    {
        return "equipment.stage.{$column}.move";
    }

    public function viewAny(User $user): bool { return $user->can('equipment.view'); }
    public function create(User $user): bool  { return $user->can('equipment.create'); }
    public function update(User $user): bool  { return $user->can('equipment.edit'); }
    public function delete(User $user): bool  { return $user->can('equipment.delete'); }

    /** Request, complete and cancel pull-outs. */
    public function pullOut(User $user): bool { return $user->can('equipment.pullout'); }

    /** See the Equipment ledger (every movement of every unit). */
    public function viewLedger(User $user): bool { return $user->can('equipment.ledger'); }

    /** May this user move a unit INTO the given column? */
    public function moveTo(User $user, string $column): bool
    {
        return in_array($column, self::COLUMNS, true) && $user->can(self::permissionFor($column));
    }
}