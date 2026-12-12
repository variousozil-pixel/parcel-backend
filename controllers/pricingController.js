// controllers/pricingController.js
// - Anyone: see the price list and get a price quote before booking.
// - Admin: set, change or remove prices (no prices are hard-coded or seeded;
//   the admin enters them through the app).

const pricingModel = require('../models/pricingModel');
const { RULE_KEYS, getZone, calculatePrice } = require('../utils/pricing');
const { logEvent } = require('../models/auditLogModel');
const { cleanText, isValidText } = require('../utils/validators');
const { isValidLocation } = require('../utils/locations');

// GET /api/v1/pricing  (public)
const getPriceList = async (req, res) => {
    // MySQL returns DECIMAL columns as text ("30.00"), so turn them into numbers
    const rules = (await pricingModel.findAll()).map((r) => ({ ...r, amount: Number(r.amount) }));
    const missing = RULE_KEYS.filter((key) => !rules.some((r) => r.rule_key === key));
    return res.status(200).json({ rules, missing });
};

// POST /api/v1/pricing/quote  (public)
// { "from": { "governorate": "Cairo", "city": "Nasr City" },
//   "to":   { "governorate": "Giza",  "city": "Dokki" },
//   "weightKg": 3, "isExpress": false }
const getQuote = async (req, res) => {
    const { from, to, weightKg, isExpress } = req.body;

    const placeOk = (p) => p && isValidLocation(p.governorate, p.city);
    if (!placeOk(from) || !placeOk(to)) {
        return res.status(400).json({ message: 'Please choose the governorates and cities from the list' });
    }
    if (isExpress !== undefined && typeof isExpress !== 'boolean') {
        return res.status(400).json({ message: 'isExpress must be true or false' });
    }

    const zone = getZone(from, to);
    const rules = await pricingModel.getRulesMap();
    const result = calculatePrice(rules, { zone, weightKg, isExpress: isExpress === true });

    if (result.error) {
        // Missing prices is the server's setup problem, a bad weight is the user's
        const status = result.error.startsWith('Weight') ? 400 : 503;
        return res.status(status).json({ message: result.error });
    }
    return res.status(200).json({
        zone,
        weightKg: Number(weightKg),
        isExpress: isExpress === true,
        currency: 'EGP',
        price: result.price,
        breakdown: result.breakdown
    });
};

// PUT /api/v1/admin/pricing/:ruleKey   { "label": "Different governorate", "amount": 70 }
const setPriceRule = async (req, res) => {
    const ruleKey = req.params.ruleKey;
    if (!RULE_KEYS.includes(ruleKey)) {
        return res.status(400).json({ message: `ruleKey must be one of: ${RULE_KEYS.join(', ')}` });
    }
    const label = cleanText(req.body.label);
    const amount = Number(req.body.amount);
    if (!isValidText(label, 2, 100)) {
        return res.status(400).json({ message: 'Label must be 2 to 100 characters' });
    }
    if (typeof req.body.amount !== 'number' || !Number.isFinite(amount) || amount < 0 || amount > 10000) {
        return res.status(400).json({ message: 'Amount must be a number from 0 to 10000' });
    }

    await pricingModel.upsert(ruleKey, label, Math.round(amount * 100) / 100);
    await logEvent({ userId: req.user.id, eventType: 'ADMIN_SET_PRICE', details: `${ruleKey} = ${amount}`, ip: req.ip });
    return res.status(200).json({ message: 'Price saved', rule: { ruleKey, label, amount } });
};

// DELETE /api/v1/admin/pricing/:ruleKey
const deletePriceRule = async (req, res) => {
    const removed = await pricingModel.remove(req.params.ruleKey);
    if (removed === 0) return res.status(404).json({ message: 'Price rule not found' });

    await logEvent({ userId: req.user.id, eventType: 'ADMIN_DELETE_PRICE', details: req.params.ruleKey, ip: req.ip });
    return res.status(200).json({ message: 'Price rule deleted' });
};

module.exports = { getPriceList, getQuote, setPriceRule, deletePriceRule };
