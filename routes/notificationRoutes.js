// routes/notificationRoutes.js
// Any logged-in user can ask for the updates they are allowed to see.

const express = require('express');
const { getUpdates } = require('../controllers/notificationController');
const { verifySession } = require('../middlewares/authMiddlewares');

const notificationRouter = express.Router();

notificationRouter.get('/', verifySession, getUpdates);

module.exports = notificationRouter;
