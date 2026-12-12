// models/auditLogModel.js
// Writes and reads the security log (audit_logs table).
// The brief asks for "Security Logging and Monitoring" - this is it.

const { db } = require('../db');

// Save one security event. We never let a logging error crash a login,
// so errors are caught and printed instead of thrown.
async function logEvent({ userId = null, eventType, details = null, ip = null }) {
    try {
        await db.query(
            `INSERT INTO audit_logs (user_id, event_type, details, ip_address)
             VALUES (?, ?, ?, ?)`,
            [userId, eventType, details, ip]
        );
    } catch (error) {
        console.error('Could not write audit log:', error.code);
    }
}

// Newest events first. LEFT JOIN so events without a user (unknown email) still show.
async function findRecent(limit = 100) {
    const [rows] = await db.query(
        `SELECT a.id, a.event_type, a.details, a.ip_address, a.created_at,
                u.email AS user_email
         FROM audit_logs AS a
         LEFT JOIN users AS u ON a.user_id = u.id
         ORDER BY a.created_at DESC, a.id DESC
         LIMIT ?`,
        [limit]
    );
    return rows;
}

// How many times one event happened for one item since a time,
// e.g. wrong delivery codes for one parcel on its current delivery attempt.
async function countEvents(eventType, details, since) {
    const [rows] = await db.query(
        `SELECT COUNT(*) AS total FROM audit_logs
         WHERE event_type = ? AND details = ? AND created_at >= ?`,
        [eventType, details, since]
    );
    return rows[0].total;
}

module.exports = { logEvent, findRecent, countEvents };
