// tests/sessionToken.test.js
// Unit tests for the session ID helper (run with: npm test).

const test = require('node:test');
const assert = require('node:assert');
const { generateSessionToken, hashToken, isWellFormedToken } = require('../utils/sessionToken');

test('a new session token is 64 hex characters', () => {
    const { token } = generateSessionToken();
    assert.match(token, /^[a-f0-9]{64}$/);
});

test('every session token is different', () => {
    const tokens = new Set();
    for (let i = 0; i < 1000; i++) tokens.add(generateSessionToken().token);
    assert.strictEqual(tokens.size, 1000);
});

test('the stored hash is not the token itself, but matches it', () => {
    const { token, tokenHash } = generateSessionToken();
    assert.notStrictEqual(tokenHash, token);       // database never sees the real token
    assert.strictEqual(hashToken(token), tokenHash); // but we can still look it up
});

test('isWellFormedToken rejects anything that is not a real token', () => {
    assert.strictEqual(isWellFormedToken(generateSessionToken().token), true);
    assert.strictEqual(isWellFormedToken(undefined), false);
    assert.strictEqual(isWellFormedToken('abc'), false);
    assert.strictEqual(isWellFormedToken("' OR '1'='1"), false); // injection attempt
    assert.strictEqual(isWellFormedToken('G'.repeat(64)), false); // not hex
});
