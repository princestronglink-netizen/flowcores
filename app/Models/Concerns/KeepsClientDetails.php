<?php

namespace App\Models\Concerns;

use App\Models\Client;
use App\Models\ClientContactPerson;
use App\Models\ClientPurchaseOrder;

/**
 * Saves a text copy of the client and contact on the record (snap_ columns), so editing or
 * deleting a client never changes old transactions / client POs.
 */
trait KeepsClientDetails
{
    public static function bootKeepsClientDetails(): void
    {
        // Copy only on create, or when another client / contact is chosen
        static::saving(function ($model) {
            if (! $model->exists || $model->isDirty(['client_id', 'client_contact_person_id'])) {
                $model->captureClientDetails();
            }
        });
    }

    public function captureClientDetails(): void
    {
        if (! $this->client_id || ! $this->client_contact_person_id) {
            return;
        }

        $columns = [
            'snap_client_name', 'snap_client_address',
            'snap_contact_person', 'snap_contact_number', 'snap_contact_email',
        ];

        $this->unsetRelation('client');
        $this->unsetRelation('contactPerson');

        // A client PO copies the text from its transaction
        if ($this instanceof ClientPurchaseOrder) {
            $tx = $this->transaction()->first();

            if ($tx && $tx->snap_client_name !== null
                && (int) $tx->client_id === (int) $this->client_id
                && (int) $tx->client_contact_person_id === (int) $this->client_contact_person_id) {
                foreach ($columns as $column) {
                    $this->setAttribute($column, $tx->getAttribute($column));
                }

                return;
            }
        }

        $client  = Client::find($this->client_id);
        $contact = ClientContactPerson::find($this->client_contact_person_id);

        $this->snap_client_name    = $client?->client_name;
        $this->snap_client_address = $client?->address;
        $this->snap_contact_person = $contact?->contact_person;
        $this->snap_contact_number = $contact?->contact_number;
        $this->snap_contact_email  = $contact?->email;
    }

    /** $record->client and $record->contactPerson show the saved text. */
    public function setRelation($relation, $value)
    {
        // clone: several records can share one loaded client, each keeps its own text
        if ($relation === 'client' && $value && $this->snap_client_name !== null) {
            $value = (clone $value)->forceFill([
                'client_name' => $this->snap_client_name,
                'address'     => $this->snap_client_address,
            ])->syncOriginal();
        }

        if ($relation === 'contactPerson' && $value && $this->snap_contact_person !== null) {
            $value = (clone $value)->forceFill([
                'contact_person' => $this->snap_contact_person,
                'contact_number' => $this->snap_contact_number,
                'email'          => $this->snap_contact_email,
            ])->syncOriginal();
        }

        return parent::setRelation($relation, $value);
    }

    /** Makes the FIRST $record->client call return the saved text too (not only later calls). */
    protected function getRelationshipFromMethod($method)
    {
        parent::getRelationshipFromMethod($method);

        return $this->relations[$method];
    }
}