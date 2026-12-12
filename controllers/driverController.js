// controllers/driverController.js
// What a driver does: collect parcels from senders (sealing them) and deliver
// them to buyers (who must give the 4-digit confirmation code).

const shipmentModel = require('../models/shipmentModel');
const deliveryRunModel = require('../models/deliveryRunModel');
const { canTransition, statusAfterFailedAttempt } = require('../utils/shipmentStatus');
const { logEvent, countEvents } = require('../models/auditLogModel');
const { MAX_WRONG_CODES, codeTriesLeft } = require('../utils/trackingCodes');
const { toPositiveInt, isValidSealNumber } = require('../utils/validators');

// Fixed reasons (no free text, so nothing personal ends up on the public tracking page)
const FAIL_REASONS = {
    not_home: 'Recipient was not home',
    no_answer: 'Recipient did not answer the phone',
    wrong_address: 'Address could not be found',
    refused: 'Recipient refused the parcel'
};

// GET /api/v1/driver/shipments  - my pickups and deliveries for today
const getMyJobs = async (req, res) => {
    const jobs = await shipmentModel.findForDriver(req.user.id);
    return res.status(200).json({ count: jobs.length, jobs });
};

// Loads a shipment this driver is allowed to work on, or sends an error.
async function loadJob(req, res, job) {
    const id = toPositiveInt(req.params.id);
    if (!id) {
        res.status(400).json({ message: 'Shipment id must be a positive whole number' });
        return null;
    }
    const jobs = await shipmentModel.findForDriver(req.user.id);
    const mine = jobs.find((j) => j.id === id && j.job === job);
    if (!mine) {
        res.status(404).json({ message: `No ${job} job with this id is assigned to you` });
        return null;
    }
    return shipmentModel.findById(id);
}

async function move(req, res, shipment, toStatus, note, extra = {}) {
    if (!canTransition(shipment.status, toStatus, 'driver')) {
        res.status(409).json({ message: `Cannot go from "${shipment.status}" to "${toStatus}"` });
        return false;
    }
    const changed = await shipmentModel.changeStatus(shipment.id, shipment.status, toStatus, req.user.id, note, extra);
    if (!changed) {
        res.status(409).json({ message: 'The shipment changed in the meantime, please refresh' });
        return false;
    }
    return true;
}

// PATCH /api/v1/driver/shipments/:id/pickup   { "sealNumber": "SEAL-00123" }
// The driver puts the parcel in a sealed company bag and records the seal number.
const confirmPickup = async (req, res) => {
    const sealNumber = String(req.body.sealNumber || '').trim().toUpperCase();
    if (!isValidSealNumber(sealNumber)) {
        return res.status(400).json({ message: 'Seal number must be 4 to 30 letters, numbers or dashes' });
    }
    const shipment = await loadJob(req, res, 'pickup');
    if (!shipment) return;
    if (await move(req, res, shipment, 'picked_up', 'Collected and sealed by driver', { seal_number: sealNumber })) {
        return res.status(200).json({ message: 'Parcel picked up and sealed', sealNumber });
    }
};

// PATCH /api/v1/driver/shipments/:id/in-transit  - on the way to the warehouse
const markInTransit = async (req, res) => {
    const shipment = await loadJob(req, res, 'pickup');
    if (!shipment) return;
    if (await move(req, res, shipment, 'in_transit', 'On the way to the warehouse')) {
        return res.status(200).json({ message: 'Parcel is on the way to the warehouse' });
    }
};

// PATCH /api/v1/driver/shipments/:id/deliver   { "confirmationCode": "4821" }
const confirmDelivery = async (req, res) => {
    const code = String(req.body.confirmationCode || '');
    if (!/^\d{4}$/.test(code)) return res.status(400).json({ message: 'confirmationCode must be 4 digits' });

    const shipment = await loadJob(req, res, 'delivery');
    if (!shipment) return;

    // Wrong codes on THIS delivery attempt (since the parcel went out for delivery)
    const wrongSoFar = await countEvents('DELIVERY_CODE_WRONG', shipment.tracking_number, shipment.updated_at);
    if (codeTriesLeft(wrongSoFar) === 0) {
        return res.status(423).json({
            message: `Too many wrong codes (${MAX_WRONG_CODES}). Report the parcel as not delivered and contact the admin.`
        });
    }

    if (code !== shipment.confirmation_code) {
        await logEvent({ userId: req.user.id, eventType: 'DELIVERY_CODE_WRONG', details: shipment.tracking_number, ip: req.ip });
        const left = codeTriesLeft(wrongSoFar + 1);
        if (left === 0) {
            await logEvent({ userId: req.user.id, eventType: 'DELIVERY_CODE_LOCKED', details: shipment.tracking_number, ip: req.ip });
            return res.status(423).json({
                message: `Too many wrong codes (${MAX_WRONG_CODES}). Report the parcel as not delivered and contact the admin.`
            });
        }
        return res.status(400).json({
            message: `Wrong confirmation code. Ask the recipient for the code from the sender. ${left} tries left.`
        });
    }
    if (await move(req, res, shipment, 'delivered', 'Delivered to the recipient')) {
        await deliveryRunModel.completeIfFinished(shipment.delivery_run_id);
        return res.status(200).json({ message: 'Parcel delivered' });
    }
};

// PATCH /api/v1/driver/shipments/:id/fail   { "reason": "not_home" }
// 1st failure: back to the warehouse to try again. 2nd failure: returned to sender.
const reportFailedDelivery = async (req, res) => {
    const reason = FAIL_REASONS[req.body.reason];
    if (!reason) {
        return res.status(400).json({ message: `reason must be one of: ${Object.keys(FAIL_REASONS).join(', ')}` });
    }
    const shipment = await loadJob(req, res, 'delivery');
    if (!shipment) return;

    const next = statusAfterFailedAttempt(shipment.failed_attempts);
    const note = next === 'returned' ? `${reason} (final attempt - returning to sender)` : reason;
    if (await move(req, res, shipment, next, note, { failed_attempts: shipment.failed_attempts + 1 })) {
        await deliveryRunModel.completeIfFinished(shipment.delivery_run_id);
        return res.status(200).json({
            message: next === 'returned' ? 'Second failed attempt: parcel will be returned to the sender'
                                         : 'Failed attempt recorded: take the parcel back to the warehouse',
            status: next
        });
    }
};

module.exports = { getMyJobs, confirmPickup, markInTransit, confirmDelivery, reportFailedDelivery };
