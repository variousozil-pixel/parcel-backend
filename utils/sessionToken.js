// utils/sessionToken.js
// Creates the random session ID that goes in the login cookie.
// Uses Node's built-in crypto module - no extra package needed.
//
// Security idea: the browser gets the RAW token, but the database only stores a
// SHA-256 HASH of it. If someone ever steals a copy of the database, they cannot
// use the hashes as cookies to log in as other users.

const crypto = require('crypto');

// 32 random bytes = 64 hex characters. Impossible to guess.
function generateSessionToken() {
    const token = crypto.randomBytes(32).toString('hex');
    return { token, tokenHash: hashToken(token) };
}

// The same token always gives the same hash, so we can look it up later.
function hashToken(token) {
    return crypto.createHash('sha256').update(String(token)).digest('hex');
}

// A real token is exactly 64 hex characters. Anything else is rejected
// before we even touch the database.
function isWellFormedToken(token) {
    return typeof token === 'string' && /^[a-f0-9]{64}$/.test(token);
}

module.exports = { generateSessionToken, hashToken, isWellFormedToken };
