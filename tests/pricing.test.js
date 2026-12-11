// tests/pricing.test.js
// Unit tests for the price calculation. Run with:  npm test

const test = require('node:test');
const assert = require('node:assert');
const { getZone, getWeightBand, calculatePrice } = require('../utils/pricing');

const rules = {
    zone_same_city: 30, zone_nearby: 45, zone_far: 70,
    weight_0_2: 0, weight_2_5: 10, weight_5_10: 25, weight_10_20: 45,
    express: 20
};

test('getZone compares governorate first, then city', () => {
    const cairoNasr = { governorate: 'Cairo', city: 'Nasr City' };
    assert.strictEqual(getZone(cairoNasr, { governorate: 'cairo ', city: 'nasr city' }), 'same_city');
    assert.strictEqual(getZone(cairoNasr, { governorate: 'Cairo', city: 'Maadi' }), 'nearby');
    assert.strictEqual(getZone(cairoNasr, { governorate: 'Alexandria', city: 'Smouha' }), 'far');
});

test('getWeightBand picks the right band and rejects bad weights', () => {
    assert.strictEqual(getWeightBand(0.5), 'weight_0_2');
    assert.strictEqual(getWeightBand(2), 'weight_0_2');
    assert.strictEqual(getWeightBand(2.1), 'weight_2_5');
    assert.strictEqual(getWeightBand(10), 'weight_5_10');
    assert.strictEqual(getWeightBand(20), 'weight_10_20');
    assert.strictEqual(getWeightBand(0), null);
    assert.strictEqual(getWeightBand(25), null);
    assert.strictEqual(getWeightBand('abc'), null);
});

test('calculatePrice adds zone + weight (+ express)', () => {
    assert.strictEqual(calculatePrice(rules, { zone: 'same_city', weightKg: 1, isExpress: false }).price, 30);
    assert.strictEqual(calculatePrice(rules, { zone: 'far', weightKg: 7, isExpress: true }).price, 115);
});

test('calculatePrice avoids floating point errors', () => {
    const r = { ...rules, zone_nearby: 0.1, weight_0_2: 0.2 };
    assert.strictEqual(calculatePrice(r, { zone: 'nearby', weightKg: 1, isExpress: false }).price, 0.3);
});

test('calculatePrice reports missing prices instead of guessing', () => {
    const result = calculatePrice({ zone_far: 70 }, { zone: 'far', weightKg: 1, isExpress: true });
    assert.match(result.error, /weight_0_2/);
    assert.match(result.error, /express/);
});
