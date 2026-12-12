// tests/validators.test.js
// Unit tests using Node's BUILT-IN test runner (no extra package needed).
// Run with:  npm test
// A unit test checks one small function on its own, with known inputs and expected outputs.

const test = require('node:test');
const assert = require('node:assert');
const {
    sanitizeEmail,
    isValidEmail,
    isStrongPassword,
    isValidPhone,
    toPositiveInt,
    validateRegistration,
    validateAddress
} = require('../utils/validators');

test('sanitizeEmail trims spaces and lowercases', () => {
    assert.strictEqual(sanitizeEmail('  Sara@Example.COM '), 'sara@example.com');
    assert.strictEqual(sanitizeEmail(undefined), '');
});

test('isValidEmail accepts normal emails and rejects bad ones', () => {
    assert.strictEqual(isValidEmail('sara@example.com'), true);
    assert.strictEqual(isValidEmail('sara@example'), false);
    assert.strictEqual(isValidEmail('not an email'), false);
    assert.strictEqual(isValidEmail(12345), false);
});

test('isStrongPassword enforces the password policy', () => {
    assert.strictEqual(isStrongPassword('Parcel@2026'), true);
    assert.strictEqual(isStrongPassword('short1!A'), true);   // exactly 8 characters
    assert.strictEqual(isStrongPassword('password'), false);  // no upper, number or symbol
    assert.strictEqual(isStrongPassword('Password1'), false); // no symbol
    assert.strictEqual(isStrongPassword('Aa1!'), false);      // too short
    assert.strictEqual(isStrongPassword(null), false);
});

test('isValidPhone accepts 8-15 digits with optional +', () => {
    assert.strictEqual(isValidPhone('01012345678'), true);
    assert.strictEqual(isValidPhone('+201012345678'), true);
    assert.strictEqual(isValidPhone('0101-234'), false);
});

test('toPositiveInt only accepts positive whole numbers', () => {
    assert.strictEqual(toPositiveInt('5'), 5);
    assert.strictEqual(toPositiveInt('0'), null);
    assert.strictEqual(toPositiveInt('-3'), null);
    assert.strictEqual(toPositiveInt('2.5'), null);
    assert.strictEqual(toPositiveInt("1 OR 1=1"), null); // SQL injection attempt is rejected
});

test('validateRegistration returns the first problem, or null when valid', () => {
    const good = { name: 'Sara Ali', email: 'sara@example.com', password: 'Parcel@2026', phone: '01012345678' };
    assert.strictEqual(validateRegistration(good), null);
    assert.match(validateRegistration({ ...good, name: 'S' }), /Name/);
    assert.match(validateRegistration({ ...good, email: 'bad' }), /email/);
    assert.match(validateRegistration({ ...good, password: 'weak' }), /Password/);
    assert.match(validateRegistration({ ...good, phone: 'abc' }), /Phone/);
    assert.strictEqual(validateRegistration({ ...good, phone: '' }), null); // phone is optional
});

test('validateAddress checks every pickup address field', () => {
    const good = {
        label: 'Shop', governorate: 'Cairo', city: 'Nasr City',
        street: '12 Abbas El Akkad St', building: 'Building 5, Flat 3', contactPhone: '01012345678'
    };
    assert.strictEqual(validateAddress(good), null);
    assert.match(validateAddress({ ...good, label: '' }), /Label/);
    assert.match(validateAddress({ ...good, city: 'C' }), /from the list/);
    assert.match(validateAddress({ ...good, governorate: 'america', city: 'new york' }), /from the list/);
    assert.match(validateAddress({ ...good, street: '' }), /Street/);
    assert.match(validateAddress({ ...good, contactPhone: '123' }), /phone/);
});
