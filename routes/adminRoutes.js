// routes/adminRoutes.js
// Every route in this file is ADMIN ONLY. Instead of adding verifyAdmin to each
// route one by one (easy to forget on a new route), it runs once for the whole
// router with router.use().

const express = require('express');
const {
    getAllUsers,
    getUserById,
    createStaffUser,
    updateUserStatus,
    getActiveSessions,
    revokeSession
} = require('../controllers/adminController');
const { setPriceRule, deletePriceRule } = require('../controllers/pricingController');
const { verifyAdmin } = require('../middlewares/authMiddlewares');

const adminRouter = express.Router();

// Logged in + role admin, for everything below
adminRouter.use(verifyAdmin);

// User management
adminRouter.get('/users', getAllUsers);                    // ?role=driver to filter
adminRouter.post('/users', createStaffUser);               // driver, warehouse or admin
adminRouter.get('/users/:id', getUserById);
adminRouter.patch('/users/:id/status', updateUserStatus);  // { "isActive": false }

// Session monitoring
adminRouter.get('/sessions', getActiveSessions);           // who is logged in now
adminRouter.patch('/sessions/:id/revoke', revokeSession);  // force-logout

// Prices (listing them is public: GET /api/v1/pricing)
adminRouter.put('/pricing/:ruleKey', setPriceRule);        // create or change a price
adminRouter.delete('/pricing/:ruleKey', deletePriceRule);

module.exports = adminRouter;
