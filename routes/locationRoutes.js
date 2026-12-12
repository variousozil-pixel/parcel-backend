// routes/locationRoutes.js
const express = require('express');
const { getLocations } = require('../controllers/locationController');

const locationRouter = express.Router();

locationRouter.get('/', getLocations);

module.exports = locationRouter;
