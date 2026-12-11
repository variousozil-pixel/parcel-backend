// models/userModel.js
// MODEL (MVC): only SQL. Controllers call these functions.
// Every query uses ? placeholders, so input is sent as data, never as SQL (Lab 8).

const { db } = require('../db');

// Safe columns to send to the browser. password_hash is NEVER included
// (the template's SELECT * leaked it).
const PUBLIC_COLUMNS = 'id, name, email, phone, role, is_active, is_available, created_at';

// For login only: includes the hash and lockout columns on purpose.
async function findByEmailWithSecrets(email) {
    const [rows] = await db.query(
        `SELECT id, name, email, role, password_hash, is_active,
                failed_login_attempts, locked_until
         FROM users WHERE email = ?`,
        [email]
    );
    return rows[0] || null;
}

async function findById(id) {
    const [rows] = await db.query(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = ?`, [id]);
    return rows[0] || null;
}

// Optional filter by role, e.g. findAll('driver')
async function findAll(role = null) {
    if (role) {
        const [rows] = await db.query(
            `SELECT ${PUBLIC_COLUMNS} FROM users WHERE role = ? ORDER BY id`,
            [role]
        );
        return rows;
    }
    const [rows] = await db.query(`SELECT ${PUBLIC_COLUMNS} FROM users ORDER BY id`);
    return rows;
}

async function create({ name, email, passwordHash, phone, role }) {
    const [result] = await db.query(
        `INSERT INTO users (name, email, password_hash, phone, role)
         VALUES (?, ?, ?, ?, ?)`,
        [name, email, passwordHash, phone || null, role]
    );
    return result.insertId;
}

async function setActive(id, isActive) {
    const [result] = await db.query('UPDATE users SET is_active = ? WHERE id = ?', [isActive, id]);
    return result.affectedRows; // 0 = no such user
}

// The user edits their own name / phone (email and role can't be changed here).
async function updateProfile(id, { name, phone }) {
    const [result] = await db.query(
        'UPDATE users SET name = ?, phone = ? WHERE id = ?',
        [name, phone || null, id]
    );
    return result.affectedRows;
}

// For "change password" only: the current hash, to check the old password.
async function findPasswordHashById(id) {
    const [rows] = await db.query('SELECT password_hash FROM users WHERE id = ?', [id]);
    return rows[0] ? rows[0].password_hash : null;
}

async function updatePassword(id, passwordHash) {
    await db.query('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, id]);
}

async function recordFailedLogin(id) {
    await db.query(
        'UPDATE users SET failed_login_attempts = failed_login_attempts + 1 WHERE id = ?',
        [id]
    );
}

async function lockAccount(id, minutes) {
    await db.query(
        `UPDATE users
         SET locked_until = DATE_ADD(NOW(), INTERVAL ? MINUTE), failed_login_attempts = 0
         WHERE id = ?`,
        [minutes, id]
    );
}

async function resetFailedLogins(id) {
    await db.query(
        'UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = ?',
        [id]
    );
}

module.exports = {
    findByEmailWithSecrets,
    findById,
    findAll,
    create,
    setActive,
    updateProfile,
    findPasswordHashById,
    updatePassword,
    recordFailedLogin,
    lockAccount,
    resetFailedLogins
};
