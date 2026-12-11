// controllers/addressController.js
// A sender's saved pickup addresses (where the driver collects parcels).
// Full CRUD. The user id always comes from the session, never from the request.

const addressModel = require('../models/addressModel');
const { cleanText, toPositiveInt, validateAddress } = require('../utils/validators');

const MAX_ADDRESSES = 10;

// Reads and cleans the address fields from the request body.
function readAddress(body) {
    return {
        label: cleanText(body.label),
        governorate: cleanText(body.governorate),
        city: cleanText(body.city),
        street: cleanText(body.street),
        building: cleanText(body.building),
        contactPhone: cleanText(body.contactPhone)
    };
}

// GET /api/v1/addresses
const getMyAddresses = async (req, res) => {
    const addresses = await addressModel.findAllByUser(req.user.id);
    return res.status(200).json({ count: addresses.length, addresses });
};

// GET /api/v1/addresses/:id
const getMyAddress = async (req, res) => {
    const id = toPositiveInt(req.params.id);
    if (!id) return res.status(400).json({ message: 'Address id must be a positive whole number' });

    const address = await addressModel.findByIdForUser(id, req.user.id);
    if (!address) return res.status(404).json({ message: 'Address not found' });
    return res.status(200).json({ address });
};

// POST /api/v1/addresses
const createAddress = async (req, res) => {
    const address = readAddress(req.body);
    const error = validateAddress(address);
    if (error) return res.status(400).json({ message: error });

    if (await addressModel.countByUser(req.user.id) >= MAX_ADDRESSES) {
        return res.status(400).json({ message: `You can save up to ${MAX_ADDRESSES} addresses` });
    }

    const id = await addressModel.create(req.user.id, address);
    const saved = await addressModel.findByIdForUser(id, req.user.id);
    return res.status(201).json({ message: 'Address saved', address: saved });
};

// PUT /api/v1/addresses/:id
const updateAddress = async (req, res) => {
    const id = toPositiveInt(req.params.id);
    if (!id) return res.status(400).json({ message: 'Address id must be a positive whole number' });

    const address = readAddress(req.body);
    const error = validateAddress(address);
    if (error) return res.status(400).json({ message: error });

    const changed = await addressModel.update(id, req.user.id, address);
    if (changed === 0) return res.status(404).json({ message: 'Address not found' });

    const saved = await addressModel.findByIdForUser(id, req.user.id);
    return res.status(200).json({ message: 'Address updated', address: saved });
};

// DELETE /api/v1/addresses/:id
const deleteAddress = async (req, res) => {
    const id = toPositiveInt(req.params.id);
    if (!id) return res.status(400).json({ message: 'Address id must be a positive whole number' });

    try {
        const removed = await addressModel.remove(id, req.user.id);
        if (removed === 0) return res.status(404).json({ message: 'Address not found' });
    } catch (err) {
        // The foreign key (ON DELETE RESTRICT) stops us deleting an address
        // that a shipment still points to.
        if (err.code === 'ER_ROW_IS_REFERENCED_2') {
            return res.status(409).json({ message: 'This address is used by a shipment and cannot be deleted' });
        }
        throw err;
    }
    return res.status(200).json({ message: 'Address deleted' });
};

module.exports = { getMyAddresses, getMyAddress, createAddress, updateAddress, deleteAddress };
