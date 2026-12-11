// models/sessionModel.js
// MODEL (MVC): SQL for the sessions table only.
// A session = one login on one device. The server keeps it here, so it can see
// who is logged in, and end any session at any time.

const { db } = require('../db');

async function create({ userId, tokenHash, minutes, ip, userAgent }) {
    const [result] = await db.query(
        `INSERT INTO sessions (user_id, token_hash, expires_at, ip_address, user_agent)
         VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE), ?, ?)`,
        [userId, tokenHash, minutes, ip, userAgent]
    );
    return result.insertId;
}

// Finds a session that is still valid: not revoked, not expired.
// Also returns the user's role and whether their account is still active.
async function findValidByTokenHash(tokenHash) {
    const [rows] = await db.query(
        `SELECT s.id AS session_id, u.id AS user_id, u.role, u.is_active
         FROM sessions AS s
         JOIN users AS u ON s.user_id = u.id
         WHERE s.token_hash = ?
           AND s.revoked_at IS NULL
           AND s.expires_at > NOW()`,
        [tokenHash]
    );
    return rows[0] || null;
}

async function touch(sessionId) {
    await db.query('UPDATE sessions SET last_seen_at = NOW() WHERE id = ?', [sessionId]);
}

// End one session (logout, or admin "force logout").
async function revoke(sessionId) {
    const [result] = await db.query(
        'UPDATE sessions SET revoked_at = NOW() WHERE id = ? AND revoked_at IS NULL',
        [sessionId]
    );
    return result.affectedRows; // 0 = not found or already ended
}

// End every session of a user (e.g. when an admin deactivates the account).
async function revokeAllForUser(userId) {
    await db.query(
        'UPDATE sessions SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL',
        [userId]
    );
}

// End every OTHER session of a user, keep the current one
// (used after a password change: other devices are logged out).
async function revokeAllForUserExcept(userId, keepSessionId) {
    await db.query(
        'UPDATE sessions SET revoked_at = NOW() WHERE user_id = ? AND id <> ? AND revoked_at IS NULL',
        [userId, keepSessionId]
    );
}

// For the admin: everyone who is logged in right now.
async function findActive() {
    const [rows] = await db.query(
        `SELECT s.id, s.user_id, u.name, u.email, u.role,
                s.ip_address, s.user_agent, s.created_at, s.last_seen_at, s.expires_at
         FROM sessions AS s
         JOIN users AS u ON s.user_id = u.id
         WHERE s.revoked_at IS NULL AND s.expires_at > NOW()
         ORDER BY s.last_seen_at DESC`
    );
    return rows;
}

module.exports = {
    create,
    findValidByTokenHash,
    touch,
    revoke,
    revokeAllForUser,
    revokeAllForUserExcept,
    findActive
};
