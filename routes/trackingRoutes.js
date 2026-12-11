// routes/trackingRoutes.js
// Public: the buyer tracks a parcel with its tracking number (no account needed).

const express = require('express');
const { trackShipment } = require('../controllers/shipmentController');

const trackingRouter = express.Router();

trackingRouter.get('/:trackingNumber', trackShipment);

module.exports = trackingRouter;
