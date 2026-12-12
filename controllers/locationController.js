// controllers/locationController.js
// Public: the governorates and cities we deliver to (used to fill dropdowns).

const { LOCATIONS } = require('../utils/locations');

// GET /api/v1/locations
const getLocations = (req, res) => res.status(200).json({ locations: LOCATIONS });

module.exports = { getLocations };
