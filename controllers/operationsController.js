// controllers/operationsController.js
// ADMIN ONLY: running the delivery operation (routes live in adminRoutes.js).
// - see all shipments, assign a pickup driver, send parcels out on a delivery run
// - dashboard numbers and the security log

const shipmentModel = require('../models/shipmentModel');
const deliveryRunModel = require('../models/deliveryRunModel');
const userModel = require('../models/userModel');
const { findRecent } = require('../models/auditLogModel');
const { STATUSES, canTransition } = require('../utils/shipmentStatus');
const { notifyStatusChange } = require('../utils/shipmentEvents');
const { toPositiveInt } = require('../utils/validators');

// Checks the id belongs to an active driver.
async function findActiveDriver(driverId) {
    const driver = driverId ? await userModel.findById(driverId) : null;
    return driver && driver.role === 'driver' && driver.is_active ? driver : null;
}

// GET /api/v1/admin/shipments?status=requested
const getAllShipments = async (req, res) => {
    const status = req.query.status;
    if (status && !STATUSES.includes(status)) {
        return res.status(400).json({ message: `status must be one of: ${STATUSES.join(', ')}` });
    }
    const shipments = status ? await shipmentModel.findByStatuses([status]) : await shipmentModel.findAll();
    return res.status(200).json({ count: shipments.length, shipments });
};

// GET /api/v1/admin/shipments/:id  - full details and timeline
const getShipmentDetails = async (req, res) => {
    const id = toPositiveInt(req.params.id);
    if (!id) return res.status(400).json({ message: 'Shipment id must be a positive whole number' });
    const shipment = await shipmentModel.findById(id);
    if (!shipment) return res.status(404).json({ message: 'Shipment not found' });
    const history = await shipmentModel.getHistory(id);
    return res.status(200).json({ shipment, history });
};

// PATCH /api/v1/admin/shipments/:id/assign-pickup   { "driverId": 4 }
const assignPickupDriver = async (req, res) => {
    const id = toPositiveInt(req.params.id);
    if (!id) return res.status(400).json({ message: 'Shipment id must be a positive whole number' });

    const driver = await findActiveDriver(toPositiveInt(req.body.driverId));
    if (!driver) return res.status(400).json({ message: 'driverId must be an active driver' });

    const shipment = await shipmentModel.findById(id);
    if (!shipment) return res.status(404).json({ message: 'Shipment not found' });
    if (!canTransition(shipment.status, 'assigned', 'admin')) {
        return res.status(409).json({ message: `A "${shipment.status}" shipment cannot be assigned` });
    }

    const changed = await shipmentModel.changeStatus(
        id, shipment.status, 'assigned', req.user.id, 'Driver assigned for pickup', { pickup_driver_id: driver.id }
    );
    if (!changed) return res.status(409).json({ message: 'The shipment changed in the meantime, please refresh' });

    notifyStatusChange(shipment, 'assigned');
    return res.status(200).json({ message: `Pickup assigned to ${driver.name}` });
};

// POST /api/v1/admin/delivery-runs   { "driverId": 4, "shipmentIds": [1, 2, 3] }
// Sends parcels that are in the warehouse out for delivery with one driver.
const createDeliveryRun = async (req, res) => {
    const driver = await findActiveDriver(toPositiveInt(req.body.driverId));
    if (!driver) return res.status(400).json({ message: 'driverId must be an active driver' });

    const ids = Array.isArray(req.body.shipmentIds) ? [...new Set(req.body.shipmentIds.map(toPositiveInt))] : [];
    if (ids.length === 0 || ids.length > 30 || ids.includes(null)) {
        return res.status(400).json({ message: 'shipmentIds must be a list of 1 to 30 shipment ids' });
    }

    // Check every parcel first, so we never send out half a run
    const shipments = [];
    for (const id of ids) {
        const s = await shipmentModel.findById(id);
        if (!s || !canTransition(s.status, 'out_for_delivery', 'admin')) {
            return res.status(409).json({ message: `Shipment ${id} is not waiting in the warehouse` });
        }
        shipments.push(s);
    }

    const runId = await deliveryRunModel.create(driver.id, req.user.id);
    let sent = 0;
    for (const s of shipments) {
        const ok = await shipmentModel.changeStatus(
            s.id, 'at_warehouse', 'out_for_delivery', req.user.id, 'Out for delivery', { delivery_run_id: runId }
        );
        if (ok) {
            sent++;
            notifyStatusChange(s, 'out_for_delivery');
        }
    }
    return res.status(201).json({ message: `Delivery run created with ${sent} parcels for ${driver.name}`, runId });
};

// GET /api/v1/admin/delivery-runs
const getDeliveryRuns = async (req, res) => {
    const runs = await deliveryRunModel.findAll();
    return res.status(200).json({ count: runs.length, runs });
};

// GET /api/v1/admin/dashboard
const getDashboard = async (req, res) => {
    const stats = await shipmentModel.getStats();
    const counts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
    for (const row of stats.byStatus) counts[row.status] = row.total;
    return res.status(200).json({
        shipmentsByStatus: counts,
        bookedToday: stats.bookedToday,
        delivered: stats.delivered,
        revenue: stats.revenue,
        currency: 'EGP'
    });
};

// GET /api/v1/admin/security-log?limit=50
const getSecurityLog = async (req, res) => {
    const limit = Math.min(toPositiveInt(req.query.limit) || 100, 500);
    const events = await findRecent(limit);
    return res.status(200).json({ count: events.length, events });
};

module.exports = {
    getAllShipments, getShipmentDetails, assignPickupDriver,
    createDeliveryRun, getDeliveryRuns, getDashboard, getSecurityLog
};
