// routes/warehouseRoutes.js
// Warehouse staff only.

const express = require('express');
const { getWarehouseShipments, checkIn } = require('../controllers/warehouseController');
const { verifySession, verifyRole } = require('../middlewares/authMiddlewares');

const warehouseRouter = express.Router();

warehouseRouter.use(verifySession, verifyRole('warehouse'));

warehouseRouter.get('/shipments', getWarehouseShipments);
warehouseRouter.patch('/shipments/:id/check-in', checkIn);          // { sealNumber }

module.exports = warehouseRouter;
