// controllers/warehouseController.js
// Warehouse staff check parcels in. The seal number on the bag must match the
// one the driver recorded at pickup - if not, the bag may have been opened.

const shipmentModel = require('../models/shipmentModel');
const { canTransition } = require('../utils/shipmentStatus');
const { notifyStatusChange } = require('../utils/shipmentEvents');
const { logEvent } = require('../models/auditLogModel');
const { toPositiveInt } = require('../utils/validators');

// GET /api/v1/warehouse/shipments  - arriving, in stock, and failed deliveries coming back
const getWarehouseShipments = async (req, res) => {
    const shipments = await shipmentModel.findByStatuses(['in_transit', 'at_warehouse', 'delivery_failed']);
    return res.status(200).json({ count: shipments.length, shipments });
};

// PATCH /api/v1/warehouse/shipments/:id/check-in   { "sealNumber": "SEAL-00123" }
const checkIn = async (req, res) => {
    const id = toPositiveInt(req.params.id);
    if (!id) return res.status(400).json({ message: 'Shipment id must be a positive whole number' });

    const shipment = await shipmentModel.findById(id);
    if (!shipment) return res.status(404).json({ message: 'Shipment not found' });
    if (!canTransition(shipment.status, 'at_warehouse', 'warehouse')) {
        return res.status(409).json({ message: `A "${shipment.status}" shipment cannot be checked in` });
    }

    const sealNumber = String(req.body.sealNumber || '').trim().toUpperCase();
    if (sealNumber !== shipment.seal_number) {
        // Possible tampering: refuse and write it to the security log for the admin
        await logEvent({
            userId: req.user.id, eventType: 'SEAL_MISMATCH',
            details: `${shipment.tracking_number}: expected ${shipment.seal_number}, got ${sealNumber || '(none)'}`,
            ip: req.ip
        });
        return res.status(409).json({ message: 'Seal number does not match. Do not accept the parcel - the admin has been alerted.' });
    }

    const note = shipment.status === 'delivery_failed' ? 'Returned to the warehouse after a failed delivery' : 'Checked in at the warehouse, seal OK';
    const changed = await shipmentModel.changeStatus(shipment.id, shipment.status, 'at_warehouse', req.user.id, note);
    if (!changed) return res.status(409).json({ message: 'The shipment changed in the meantime, please refresh' });

    notifyStatusChange(shipment, 'at_warehouse');
    return res.status(200).json({ message: 'Parcel checked in' });
};

module.exports = { getWarehouseShipments, checkIn };
