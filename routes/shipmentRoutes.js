// routes/shipmentRoutes.js
// Senders managing their own shipments.

const express = require('express');
const { bookShipment, getMyShipments, getMyShipment, cancelShipment } = require('../controllers/shipmentController');
const { verifySession, verifyRole } = require('../middlewares/authMiddlewares');

const shipmentRouter = express.Router();

shipmentRouter.use(verifySession, verifyRole('sender'));

shipmentRouter.post('/', bookShipment);
shipmentRouter.get('/', getMyShipments);
shipmentRouter.get('/:id', getMyShipment);
shipmentRouter.patch('/:id/cancel', cancelShipment);

module.exports = shipmentRouter;
