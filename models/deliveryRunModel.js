// models/deliveryRunModel.js
// A delivery run = one driver taking a group of parcels out from the warehouse.

const { db } = require('../db');

async function create(driverId, createdBy) {
    const [result] = await db.query(
        `INSERT INTO delivery_runs (driver_id, created_by, status, started_at)
         VALUES (?, ?, 'in_progress', NOW())`,
        [driverId, createdBy]
    );
    return result.insertId;
}

async function findAll() {
    const [rows] = await db.query(
        `SELECT r.id, r.status, r.created_at, r.started_at, r.completed_at,
                u.name AS driver_name, COUNT(s.id) AS parcels
         FROM delivery_runs AS r
         JOIN users AS u ON r.driver_id = u.id
         LEFT JOIN shipments AS s ON s.delivery_run_id = r.id
         GROUP BY r.id, u.name ORDER BY r.id DESC`
    );
    return rows;
}

// Close the run once none of its parcels are still out for delivery.
async function completeIfFinished(runId) {
    await db.query(
        `UPDATE delivery_runs SET status = 'completed', completed_at = NOW()
         WHERE id = ? AND status = 'in_progress'
           AND NOT EXISTS (SELECT 1 FROM shipments WHERE delivery_run_id = ? AND status = 'out_for_delivery')`,
        [runId, runId]
    );
}

module.exports = { create, findAll, completeIfFinished };
