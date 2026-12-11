// tests/trackingCodes.test.js
const test = require('node:test');
const assert = require('node:assert');
const { generateTrackingNumber, generateConfirmationCode, isValidTrackingNumber } = require('../utils/trackingCodes');

test('tracking numbers look like PMS-123456789 and are random', () => {
    const a = generateTrackingNumber();
    assert.match(a, /^PMS-\d{9}$/);
    assert.strictEqual(isValidTrackingNumber(a), true);
    const many = new Set(Array.from({ length: 200 }, generateTrackingNumber));
    assert.ok(many.size > 195);
});

test('isValidTrackingNumber rejects anything else', () => {
    assert.strictEqual(isValidTrackingNumber('PMS-12'), false);
    assert.strictEqual(isValidTrackingNumber("PMS-123456789' OR 1=1"), false);
    assert.strictEqual(isValidTrackingNumber(undefined), false);
});

test('confirmation codes are always 4 digits', () => {
    for (let i = 0; i < 200; i++) assert.match(generateConfirmationCode(), /^\d{4}$/);
});
