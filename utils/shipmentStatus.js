// utils/shipmentStatus.js
// The parcel's life cycle in one place. Every status change in the app is
// checked against this list, so a parcel can never jump to an impossible
// status (e.g. "delivered" straight after "requested").
// Pure functions only, so they are unit tested in tests/shipmentStatus.test.js.
//
//   requested -> assigned -> picked_up -> in_transit -> at_warehouse
//        -> out_for_delivery -> delivered
//   out_for_delivery -> delivery_failed -> at_warehouse (try again)
//   2nd failed attempt -> returned (back to the sender)
//   requested / assigned -> cancelled (only before pickup)

const STATUSES = [
    'requested', 'assigned', 'picked_up', 'in_transit', 'at_warehouse',
    'out_for_delivery', 'delivered', 'delivery_failed', 'returned', 'cancelled'
];

// from status -> { to status: role allowed to make that change }
const TRANSITIONS = {
    requested:        { assigned: 'admin', cancelled: 'sender' },
    assigned:         { picked_up: 'driver', cancelled: 'sender' },
    picked_up:        { in_transit: 'driver' },
    in_transit:       { at_warehouse: 'warehouse' },
    at_warehouse:     { out_for_delivery: 'admin' },
    out_for_delivery: { delivered: 'driver', delivery_failed: 'driver', returned: 'driver' },
    delivery_failed:  { at_warehouse: 'warehouse' },
    delivered:        {},
    returned:         {},
    cancelled:        {}
};

const MAX_DELIVERY_ATTEMPTS = 2;

// Can this role move a parcel from one status to another?
const canTransition = (from, to, role) => {
    const allowed = TRANSITIONS[from];
    return Boolean(allowed && allowed[to] && allowed[to] === role);
};

// After a failed delivery: try again, or send it back after the last attempt.
const statusAfterFailedAttempt = (failedAttemptsSoFar) =>
    failedAttemptsSoFar + 1 >= MAX_DELIVERY_ATTEMPTS ? 'returned' : 'delivery_failed';

const isFinal = (status) => Object.keys(TRANSITIONS[status] || {}).length === 0;

module.exports = { STATUSES, TRANSITIONS, MAX_DELIVERY_ATTEMPTS, canTransition, statusAfterFailedAttempt, isFinal };
