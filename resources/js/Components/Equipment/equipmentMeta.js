// Keep in sync with App\Models\Equipment constants.
export const CONDITIONS = [
    { value: 'new', label: 'New', tone: 'bg-sky-100 text-sky-700' },
    { value: 'service_unit', label: 'Service unit', tone: 'bg-amber-100 text-amber-700' },
    { value: 'for_disposal', label: 'For disposal', tone: 'bg-red-100 text-red-700' },
];

export const LOCATIONS = [
    { value: 'warehouse', label: 'Warehouse' },
    { value: 'client_site', label: 'At client' },
    { value: 'service_center', label: 'Service center' },
    { value: 'other', label: 'Other' },
];

// A pulled-out unit can only be moved to one of these conditions (never back to "New").
export const AFTER_PULL_OUT_CONDITIONS = CONDITIONS.filter((c) => c.value !== 'new');

// Where a unit can go when it is pulled out (never back to a client).
export const PULL_OUT_DESTINATIONS = LOCATIONS.filter((l) => l.value !== 'client_site');

export const conditionMeta = (v) => CONDITIONS.find((c) => c.value === v) ?? { label: v, tone: 'bg-slate-100 text-slate-600' };
export const conditionLabel = (v) => CONDITIONS.find((c) => c.value === v)?.label ?? v;
export const locationLabel = (v) => LOCATIONS.find((l) => l.value === v)?.label ?? v;

export const locationText = (e) => {
    const base = e.location_type === 'client_site' ? e.client?.client_name ?? 'Client site' : locationLabel(e.location_type);
    return e.location_detail ? `${base} · ${e.location_detail}` : base;
};

export const EVENT_LABELS = {
    created: 'Added',
    condition: 'Condition changed',
    location: 'Location changed',
    pull_out_requested: 'Marked for pull-out',
    issued: 'Issued to site',
    transferred: 'Moved',
    pulled_out: 'Pulled out',
    pull_out_cancelled: 'Pull-out cancelled',
    pull_out_updated: 'Pull-out changed',
    disposed: 'Disposed (archived)',
};

/* ----------------------------- Board columns ----------------------------- */
// Same look as the pipeline stages. `hint` is the one-line explanation under the column name.
// "Service" and "Disposed" are NOT columns: they are drop zones under the board (see EquipmentBoard).
// A service unit stays in "In stock" and shows a "Service unit" badge.

export const COLUMNS = [
    { id: 'stock', label: 'In stock', hint: 'In the warehouse: new or service units', dot: 'bg-sky-500', badge: 'bg-sky-100 text-sky-700' },
    { id: 'client', label: 'At client', hint: 'Drag to "Needs pull-out" to bring it back', dot: 'bg-violet-500', badge: 'bg-violet-100 text-violet-700' },
    { id: 'needs', label: 'Needs pull-out', hint: 'Waiting for pickup. Drop on "In stock" once it is out', dot: 'bg-amber-500', badge: 'bg-amber-100 text-amber-700' },
    { id: 'pulled', label: 'Pulled out', hint: 'Out from the client. Now move it to Service or For disposal', dot: 'bg-teal-500', badge: 'bg-teal-100 text-teal-700' },
    { id: 'disposal', label: 'For disposal', hint: 'To be retired. Drop on "Disposed" to archive', dot: 'bg-red-500', badge: 'bg-red-100 text-red-700' },
];

/**
 * Which board column a unit sits in. Service units stay in "In stock" (they show a badge).
 * A unit that was just pulled out waits in "Pulled out" until the user moves it (nothing is automatic).
 */
export const columnOf = (e) => {
    if (e.location_type === 'client_site') return e.pull_out_status === 'for_pull_out' ? 'needs' : 'client';
    if (e.pull_out_status === 'pulled_out') return 'pulled';
    if (e.condition === 'for_disposal') return 'disposal';
    return 'stock';
};

/** Can this user move units INTO the column? (server sends can.columns) */
export const mayMoveTo = (can, col) => Boolean(can?.columns?.includes(col));