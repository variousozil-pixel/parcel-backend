// routes/pricingRoutes.js
// Public: anyone can see prices and get a quote before signing up.
// (Changing prices is admin only - see adminRoutes.js.)

const express = require('express');
const { getPriceList, getQuote } = require('../controllers/pricingController');

const pricingRouter = express.Router();

pricingRouter.get('/', getPriceList);
pricingRouter.post('/quote', getQuote);

module.exports = pricingRouter;
