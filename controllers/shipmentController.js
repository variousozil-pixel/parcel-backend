// controllers/shipmentController.js
// Senders: book, list, view and cancel their shipments.
// Anyone: track a parcel by its tracking number (the buyer has no account).

const shipmentModel = require('../models/shipmentModel');
const addressModel = require('../models/addressModel');
const pricingModel = require('../models/pricingModel');
const { getZone, calculatePrice } = require('../utils/pricing');
const { canTransition } = require('../utils/shipmentStatus');
const { generateTrackingNumber, generateConfirmationCode, isValidTrackingNumber } = require('../utils/trackingCodes');
const { notifyStatusChange } = require('../utils/shipmentEvents');
const { cleanText, toPositiveInt, validateRecipient, isValidText } = require('../utils/validators');

// POST /api/v1/shipments
// { "pickupAddressId": 1, "weightKg": 2.5, "isExpress": false, "description": "Candy box",
//   "recipient": { "name", "phone", "governorate", "city", "street", "building" } }
const bookShipment = async (req, res) => {
    const pickupAddressId = toPositiveInt(req.body.pickupAddressId);
    const r = req.body.recipient || {};
    const recipient = {
        name: cleanText(r.name), phone: cleanText(r.phone), governorate: cleanText(r.governorate),
        city: cleanText(r.city), street: cleanText(r.street), building: cleanText(r.building)
    };
    const description = cleanText(req.body.description);
    const isExpress = req.body.isExpress === undefined ? false : req.body.isExpress;
    const weightKg = req.body.weightKg;

    if (!pickupAddressId) return res.status(400).json({ message: 'pickupAddressId must be a positive whole number' });
    const error = validateRecipient(recipient);
    if (error) return res.status(400).json({ message: error });
    if (typeof isExpress !== 'boolean') return res.status(400).json({ message: 'isExpress must be true or false' });
    if (typeof weightKg !== 'number') return res.status(400).json({ message: 'weightKg must be a number' });
    if (description && !isValidText(description, 1, 255)) {
        return res.status(400).json({ message: 'Description can be at most 255 characters' });
    }

    // The pickup address must be one of THIS sender's addresses
    const pickup = await addressModel.findByIdForUser(pickupAddressId, req.user.id);
    if (!pickup) return res.status(404).json({ message: 'Pickup address not found' });

    // The price is ALWAYS worked out on the server. A price sent by the
    // browser is ignored, so nobody can book a parcel for 0 EGP.
    const zone = getZone(pickup, recipient);
    const quote = calculatePrice(await pricingModel.getRulesMap(), { zone, weightKg, isExpress });
    if (quote.error) {
        const status = quote.error.startsWith('Weight') ? 400 : 503;
        return res.status(status).json({ message: quote.error });
    }

    // Tracking numbers are random; in the very unlikely case of a clash, try again.
    let id;
    let trackingNumber;
    for (let attempt = 0; attempt < 3 && !id; attempt++) {
        trackingNumber = generateTrackingNumber();
        try {
            id = await shipmentModel.create({
                trackingNumber, senderId: req.user.id, pickupAddressId, recipient, description,
                weightKg, isExpress, zone, price: quote.price, confirmationCode: generateConfirmationCode()
            });
        } catch (err) {
            if (err.code !== 'ER_DUP_ENTRY') throw err;
        }
    }
    if (!id) return res.status(500).json({ message: 'Could not create a tracking number, please try again' });

    await shipmentModel.addHistory(id, null, 'requested', req.user.id, 'Shipment booked');
    const shipment = await shipmentModel.findById(id);
    return res.status(201).json({
        message: 'Shipment booked. A driver will be assigned to collect it.',
        shipment: forSender(shipment)
    });
};

// The fields a sender may see (includes the confirmation code to give the buyer).
function forSender(s) {
    return {
        id: s.id, trackingNumber: s.tracking_number, status: s.status,
        price: Number(s.price), zone: s.zone, weightKg: Number(s.weight_kg), isExpress: Boolean(s.is_express),
        description: s.description, confirmationCode: s.confirmation_code, sealNumber: s.seal_number,
        failedAttempts: s.failed_attempts, pickupDriver: s.pickup_driver_name || null,
        pickup: { label: s.pickup_label, city: s.pickup_city, street: s.pickup_street },
        recipient: {
            name: s.recipient_name, phone: s.recipient_phone, governorate: s.recipient_governorate,
            city: s.recipient_city, street: s.recipient_street, building: s.recipient_building
        },
        createdAt: s.created_at, updatedAt: s.updated_at
    };
}

// Loads a shipment and checks it belongs to the logged-in sender.
// Returns 404 (not 403) for other people's shipments, so ids cannot be probed.
async function loadOwnShipment(req, res) {
    const id = toPositiveInt(req.params.id);
    if (!id) {
        res.status(400).json({ message: 'Shipment id must be a positive whole number' });
        return null;
    }
    const shipment = await shipmentModel.findById(id);
    if (!shipment || shipment.sender_id !== req.user.id) {
        res.status(404).json({ message: 'Shipment not found' });
        return null;
    }
    return shipment;
}

// GET /api/v1/shipments
const getMyShipments = async (req, res) => {
    const shipments = await shipmentModel.findAllBySender(req.user.id);
    return res.status(200).json({ count: shipments.length, shipments });
};

// GET /api/v1/shipments/:id
const getMyShipment = async (req, res) => {
    const shipment = await loadOwnShipment(req, res);
    if (!shipment) return;
    const history = await shipmentModel.getHistory(shipment.id);
    return res.status(200).json({ shipment: forSender(shipment), history });
};

// PATCH /api/v1/shipments/:id/cancel  (only before pickup)
const cancelShipment = async (req, res) => {
    const shipment = await loadOwnShipment(req, res);
    if (!shipment) return;

    if (!canTransition(shipment.status, 'cancelled', 'sender')) {
        return res.status(409).json({ message: `A shipment that is "${shipment.status}" can no longer be cancelled` });
    }
    const changed = await shipmentModel.changeStatus(shipment.id, shipment.status, 'cancelled', req.user.id, 'Cancelled by sender');
    if (!changed) return res.status(409).json({ message: 'The shipment changed in the meantime, please refresh' });

    notifyStatusChange(shipment, 'cancelled');
    return res.status(200).json({ message: 'Shipment cancelled' });
};

// GET /api/v1/track/:trackingNumber  (public - no login)
// Shows only what a buyer needs: status, cities and the timeline.
// No names, phones, addresses or the confirmation code.
const trackShipment = async (req, res) => {
    const trackingNumber = String(req.params.trackingNumber || '').toUpperCase();
    if (!isValidTrackingNumber(trackingNumber)) {
        return res.status(400).json({ message: 'Tracking numbers look like PMS-123456789' });
    }
    const shipment = await shipmentModel.findByTrackingNumber(trackingNumber);
    if (!shipment) return res.status(404).json({ message: 'No shipment with this tracking number' });

    const history = await shipmentModel.getHistory(shipment.id);
    return res.status(200).json({
        trackingNumber: shipment.tracking_number,
        status: shipment.status,
        from: shipment.pickup_city,
        to: `${shipment.recipient_city}, ${shipment.recipient_governorate}`,
        isExpress: Boolean(shipment.is_express),
        bookedAt: shipment.created_at,
        lastUpdate: shipment.updated_at,
        timeline: history.map((h) => ({ status: h.new_status, note: h.note, at: h.created_at }))
    });
};

module.exports = { bookShipment, getMyShipments, getMyShipment, cancelShipment, trackShipment };
