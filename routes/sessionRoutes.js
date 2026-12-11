// routes/sessionRoutes.js
// Admin only: monitor and end login sessions.

const express = require('express');
const { getActiveSessions, revokeSession } = require('../controllers/sessionController');
const { verifyAdmin } = require('../middlewares/authMiddlewares');

const sessionRouter = express.Router();

// List everyone who is logged in right now
sessionRouter.get('/', verifyAdmin, getActiveSessions);

// Force-logout one session
sessionRouter.patch('/:id/revoke', verifyAdmin, revokeSession);

module.exports = sessionRouter;
