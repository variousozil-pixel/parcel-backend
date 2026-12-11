// models/shipmentModel.js
// MODEL (MVC): SQL for shipments and their status history (the timeline).

const { db } = require('../db');

const LIST_COLUMNS = `s.id, s.tracking_number, s.status, s.recipient_name, s.recipient_city,
    s.recipient_governorate, s.weight_kg, s.is_express, s.zone, s.price, s.created_at, s.updated_at`;

async function create(data) {
    const [result] = await db.query(
        `INSERT INTO shipments (tracking_number, sender_id, pickup_address_id,
            recipient_name, recipient_phone, recipient_governorate, recipient_city,
            recipient_street, recipient_building, description, weight_kg, is_express,
            zone, price, confirmation_code)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [data.trackingNumber, data.senderId, data.pickupAddressId,
         data.recipient.name, data.recipient.phone, data.recipient.governorate, data.recipient.city,
         data.recipient.street, data.recipient.building, data.description || null,
         data.weightKg, data.isExpress, data.zone, data.price, data.confirmationCode]
    );
    return result.insertId;
}

// Full details of one shipment (used after checking who is allowed to see it).
async function findById(id) {
    const [rows] = await db.query(
        `SELECT s.*, a.label AS pickup_label, a.governorate AS pickup_governorate,
                a.city AS pickup_city, a.street AS pickup_street, a.building AS pickup_building,
                a.contact_phone AS pickup_phone, d.name AS pickup_driver_name
         FROM shipments AS s
         JOIN pickup_addresses AS a ON s.pickup_address_id = a.id
         LEFT JOIN users AS d ON s.pickup_driver_id = d.id
         WHERE s.id = ?`,
        [id]
    );
    return rows[0] || null;
}

async function findAllBySender(senderId) {
    const [rows] = await db.query(
        `SELECT ${LIST_COLUMNS} FROM shipments AS s WHERE s.sender_id = ? ORDER BY s.id DESC`,
        [senderId]
    );
    return rows;
}

// For staff lists. statuses = ['in_transit', 'at_warehouse'] etc.
async function findByStatuses(statuses) {
    const [rows] = await db.query(
        `SELECT ${LIST_COLUMNS}, u.name AS sender_name
         FROM shipments AS s JOIN users AS u ON s.sender_id = u.id
         WHERE s.status IN (?) ORDER BY s.updated_at`,
        [statuses]
    );
    return rows;
}

async function findAll() {
    const [rows] = await db.query(
        `SELECT ${LIST_COLUMNS}, u.name AS sender_name
         FROM shipments AS s JOIN users AS u ON s.sender_id = u.id
         ORDER BY s.id DESC`
    );
    return rows;
}

// A driver's work: pickups assigned to them + deliveries in their open runs.
async function findForDriver(driverId) {
    const [rows] = await db.query(
        `SELECT ${LIST_COLUMNS}, s.recipient_street, s.recipient_building, s.recipient_phone,
                a.city AS pickup_city, a.street AS pickup_street, a.building AS pickup_building,
                a.contact_phone AS pickup_phone,
                CASE WHEN s.status = 'out_for_delivery' THEN 'delivery' ELSE 'pickup' END AS job
         FROM shipments AS s
         JOIN pickup_addresses AS a ON s.pickup_address_id = a.id
         LEFT JOIN delivery_runs AS r ON s.delivery_run_id = r.id
         WHERE (s.pickup_driver_id = ? AND s.status IN ('assigned', 'picked_up'))
            OR (r.driver_id = ? AND s.status = 'out_for_delivery')
         ORDER BY s.updated_at`,
        [driverId, driverId]
    );
    return rows;
}

async function findByTrackingNumber(trackingNumber) {
    const [rows] = await db.query(
        `SELECT s.id, s.tracking_number, s.status, s.recipient_city, s.recipient_governorate,
                s.is_express, s.created_at, s.updated_at, a.city AS pickup_city
         FROM shipments AS s JOIN pickup_addresses AS a ON s.pickup_address_id = a.id
         WHERE s.tracking_number = ?`,
        [trackingNumber]
    );
    return rows[0] || null;
}

// Changes the status ONLY if it is still what we expect (fromStatus).
// If two people press the button at the same time, only one change wins,
// so the history can never skip or repeat a step.
// extra = other columns to set at the same time, e.g. { seal_number: 'SEAL-1' }
const EXTRA_COLUMNS = ['pickup_driver_id', 'seal_number', 'failed_attempts', 'delivery_run_id'];

async function changeStatus(id, fromStatus, toStatus, changedBy, note = null, extra = {}) {
    const sets = ['status = ?'];
    const values = [toStatus];
    for (const [column, value] of Object.entries(extra)) {
        if (!EXTRA_COLUMNS.includes(column)) throw new Error(`Column not allowed: ${column}`);
        sets.push(`${column} = ?`);
        values.push(value);
    }
    values.push(id, fromStatus);

    const [result] = await db.query(
        `UPDATE shipments SET ${sets.join(', ')} WHERE id = ? AND status = ?`,
        values
    );
    if (result.affectedRows === 0) return false;

    await db.query(
        `INSERT INTO shipment_status_history (shipment_id, old_status, new_status, changed_by, note)
         VALUES (?, ?, ?, ?, ?)`,
        [id, fromStatus, toStatus, changedBy, note]
    );
    return true;
}

async function addHistory(id, oldStatus, newStatus, changedBy, note = null) {
    await db.query(
        `INSERT INTO shipment_status_history (shipment_id, old_status, new_status, changed_by, note)
         VALUES (?, ?, ?, ?, ?)`,
        [id, oldStatus, newStatus, changedBy, note]
    );
}

async function getHistory(id) {
    const [rows] = await db.query(
        `SELECT old_status, new_status, note, created_at
         FROM shipment_status_history WHERE shipment_id = ? ORDER BY id`,
        [id]
    );
    return rows;
}

// Notifications (HTTP polling): status changes newer than afterId that this
// user is allowed to see. The history table's id only goes up, so the browser
// just remembers the last id it saw and asks "anything after this?".
//   sender    -> changes to their own parcels
//   driver    -> changes to parcels they collect or deliver
//   admin / warehouse -> every change
async function findUpdatesSince(afterId, user) {
    let where = 'h.id > ?';
    const values = [afterId];
    if (user.role === 'sender') {
        where += ' AND s.sender_id = ?';
        values.push(user.id);
    } else if (user.role === 'driver') {
        where += ' AND (s.pickup_driver_id = ? OR r.driver_id = ?)';
        values.push(user.id, user.id);
    }
    const [rows] = await db.query(
        `SELECT h.id, s.tracking_number, h.new_status AS status, h.note, h.created_at
         FROM shipment_status_history AS h
         JOIN shipments AS s ON h.shipment_id = s.id
         LEFT JOIN delivery_runs AS r ON s.delivery_run_id = r.id
         WHERE ${where}
         ORDER BY h.id
         LIMIT 50`,
        values
    );
    return rows;
}

// The newest history id, so a page that just opened starts from "now".
async function getLatestHistoryId() {
    const [[row]] = await db.query('SELECT COALESCE(MAX(id), 0) AS latest FROM shipment_status_history');
    return row.latest;
}

// Admin dashboard numbers
async function getStats() {
    const [byStatus] = await db.query('SELECT status, COUNT(*) AS total FROM shipments GROUP BY status');
    const [[money]] = await db.query(
        `SELECT COUNT(*) AS delivered, COALESCE(SUM(price), 0) AS revenue
         FROM shipments WHERE status = 'delivered'`
    );
    const [[today]] = await db.query(
        'SELECT COUNT(*) AS booked_today FROM shipments WHERE DATE(created_at) = CURDATE()'
    );
    return { byStatus, delivered: money.delivered, revenue: Number(money.revenue), bookedToday: today.booked_today };
}

module.exports = {
    create, findById, findAllBySender, findByStatuses, findAll, findForDriver,
    findByTrackingNumber, changeStatus, addHistory, getHistory, getStats,
    findUpdatesSince, getLatestHistoryId
};
