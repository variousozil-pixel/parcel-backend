// models/addressModel.js
// MODEL (MVC): SQL for the pickup_addresses table only.
// Every query includes "AND user_id = ?", so a sender can only ever see or
// change THEIR OWN addresses, even if they guess another address id in the URL.

const { db } = require('../db');

const COLUMNS = 'id, label, governorate, city, street, building, contact_phone, created_at';

async function findAllByUser(userId) {
    const [rows] = await db.query(
        `SELECT ${COLUMNS} FROM pickup_addresses WHERE user_id = ? ORDER BY id`,
        [userId]
    );
    return rows;
}

async function findByIdForUser(id, userId) {
    const [rows] = await db.query(
        `SELECT ${COLUMNS} FROM pickup_addresses WHERE id = ? AND user_id = ?`,
        [id, userId]
    );
    return rows[0] || null;
}

async function countByUser(userId) {
    const [rows] = await db.query(
        'SELECT COUNT(*) AS total FROM pickup_addresses WHERE user_id = ?',
        [userId]
    );
    return rows[0].total;
}

async function create(userId, { label, governorate, city, street, building, contactPhone }) {
    const [result] = await db.query(
        `INSERT INTO pickup_addresses (user_id, label, governorate, city, street, building, contact_phone)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [userId, label, governorate, city, street, building, contactPhone]
    );
    return result.insertId;
}

async function update(id, userId, { label, governorate, city, street, building, contactPhone }) {
    const [result] = await db.query(
        `UPDATE pickup_addresses
         SET label = ?, governorate = ?, city = ?, street = ?, building = ?, contact_phone = ?
         WHERE id = ? AND user_id = ?`,
        [label, governorate, city, street, building, contactPhone, id, userId]
    );
    return result.affectedRows; // 0 = not found, or not theirs
}

async function remove(id, userId) {
    const [result] = await db.query(
        'DELETE FROM pickup_addresses WHERE id = ? AND user_id = ?',
        [id, userId]
    );
    return result.affectedRows;
}

module.exports = { findAllByUser, findByIdForUser, countByUser, create, update, remove };
