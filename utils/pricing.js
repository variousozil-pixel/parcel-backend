// utils/pricing.js
// Pure price calculation (no database), so it is easy to unit test
// (tests/pricing.test.js). The AMOUNTS come from the pricing_rules table,
// which the admin fills in through the app; this file only does the maths.
//
// price = zone price + weight band price (+ express surcharge if express)

// Every rule the admin must set before prices can be calculated.
const RULE_KEYS = [
    'zone_same_city',  // pickup and delivery in the same city
    'zone_nearby',     // same governorate, different city
    'zone_far',        // different governorate
    'weight_0_2',      // up to 2 kg
    'weight_2_5',      // over 2 kg, up to 5 kg
    'weight_5_10',     // over 5 kg, up to 10 kg
    'weight_10_20',    // over 10 kg, up to 20 kg (20 kg is the maximum)
    'express'          // extra charge for express delivery
];

const MAX_WEIGHT_KG = 20;

// Compare place names without caring about spaces or capital letters.
const samePlace = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

// Works out the zone from the pickup and delivery locations.
const getZone = (from, to) => {
    if (!samePlace(from.governorate, to.governorate)) return 'far';
    if (!samePlace(from.city, to.city)) return 'nearby';
    return 'same_city';
};

// Returns the weight band rule key, or null if the weight is not allowed.
const getWeightBand = (weightKg) => {
    const w = Number(weightKg);
    if (!Number.isFinite(w) || w <= 0 || w > MAX_WEIGHT_KG) return null;
    if (w <= 2) return 'weight_0_2';
    if (w <= 5) return 'weight_2_5';
    if (w <= 10) return 'weight_5_10';
    return 'weight_10_20';
};

// rules = { zone_far: 80, weight_0_2: 20, ... } (from the database)
// Returns { price, breakdown } or { error } if a needed price is missing.
const calculatePrice = (rules, { zone, weightKg, isExpress }) => {
    const weightBand = getWeightBand(weightKg);
    if (!weightBand) return { error: `Weight must be more than 0 and at most ${MAX_WEIGHT_KG} kg` };

    const needed = [`zone_${zone}`, weightBand];
    if (isExpress) needed.push('express');

    const missing = needed.filter((key) => rules[key] === undefined);
    if (missing.length > 0) {
        return { error: `Prices are not set up yet (missing: ${missing.join(', ')})` };
    }

    const breakdown = needed.map((key) => ({ rule: key, amount: Number(rules[key]) }));
    // Work in piastres (whole numbers) to avoid 0.1 + 0.2 = 0.30000000000000004
    const totalPiastres = breakdown.reduce((sum, item) => sum + Math.round(item.amount * 100), 0);

    return { price: totalPiastres / 100, breakdown };
};

module.exports = { RULE_KEYS, MAX_WEIGHT_KG, getZone, getWeightBand, calculatePrice };
