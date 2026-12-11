// routes/driverRoutes.js
// Drivers only.

const express = require('express');
const {
    getMyJobs, confirmPickup, markInTransit, confirmDelivery, reportFailedDelivery
} = require('../controllers/driverController');
const { verifySession, verifyRole } = require('../middlewares/authMiddlewares');

const driverRouter = express.Router();

driverRouter.use(verifySession, verifyRole('driver'));

driverRouter.get('/shipments', getMyJobs);
driverRouter.patch('/shipments/:id/pickup', confirmPickup);         // { sealNumber }
driverRouter.patch('/shipments/:id/in-transit', markInTransit);
driverRouter.patch('/shipments/:id/deliver', confirmDelivery);      // { confirmationCode }
driverRouter.patch('/shipments/:id/fail', reportFailedDelivery);    // { reason }

module.exports = driverRouter;
