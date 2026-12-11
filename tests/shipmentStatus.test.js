// tests/shipmentStatus.test.js
// Unit tests for the parcel life cycle rules. Run with:  npm test

const test = require('node:test');
const assert = require('node:assert');
const { canTransition, statusAfterFailedAttempt, isFinal } = require('../utils/shipmentStatus');

test('the normal journey is allowed, step by step, by the right role', () => {
    assert.strictEqual(canTransition('requested', 'assigned', 'admin'), true);
    assert.strictEqual(canTransition('assigned', 'picked_up', 'driver'), true);
    assert.strictEqual(canTransition('picked_up', 'in_transit', 'driver'), true);
    assert.strictEqual(canTransition('in_transit', 'at_warehouse', 'warehouse'), true);
    assert.strictEqual(canTransition('at_warehouse', 'out_for_delivery', 'admin'), true);
    assert.strictEqual(canTransition('out_for_delivery', 'delivered', 'driver'), true);
});

test('skipping steps or using the wrong role is refused', () => {
    assert.strictEqual(canTransition('requested', 'delivered', 'driver'), false);
    assert.strictEqual(canTransition('requested', 'assigned', 'sender'), false);
    assert.strictEqual(canTransition('in_transit', 'at_warehouse', 'driver'), false);
    assert.strictEqual(canTransition('delivered', 'returned', 'admin'), false);
    assert.strictEqual(canTransition('nonsense', 'assigned', 'admin'), false);
});

test('a sender can cancel only before pickup', () => {
    assert.strictEqual(canTransition('requested', 'cancelled', 'sender'), true);
    assert.strictEqual(canTransition('assigned', 'cancelled', 'sender'), true);
    assert.strictEqual(canTransition('picked_up', 'cancelled', 'sender'), false);
});

test('the second failed delivery sends the parcel back', () => {
    assert.strictEqual(statusAfterFailedAttempt(0), 'delivery_failed');
    assert.strictEqual(statusAfterFailedAttempt(1), 'returned');
});

test('delivered, returned and cancelled are final', () => {
    assert.strictEqual(isFinal('delivered'), true);
    assert.strictEqual(isFinal('returned'), true);
    assert.strictEqual(isFinal('cancelled'), true);
    assert.strictEqual(isFinal('in_transit'), false);
});
