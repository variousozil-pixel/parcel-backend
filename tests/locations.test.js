const test = require('node:test');
const assert = require('node:assert');
const { isValidLocation } = require('../utils/locations');

test('accepts a city that belongs to its governorate', () => {
    assert.strictEqual(isValidLocation('Cairo', 'Nasr City'), true);
    assert.strictEqual(isValidLocation('Giza', 'Dokki'), true);
});

test('rejects places that are not on the list', () => {
    assert.strictEqual(isValidLocation('america', 'new york'), false);
    assert.strictEqual(isValidLocation('Cairo', 'Dokki'), false); // Dokki is in Giza
    assert.strictEqual(isValidLocation('toString', 'x'), false);
    assert.strictEqual(isValidLocation(undefined, undefined), false);
});
