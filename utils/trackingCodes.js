// utils/trackingCodes.js
// Random codes made with Node's built-in crypto module (not Math.random,
// which is predictable and must not be used for anything security related).

const crypto = require('crypto');

// e.g. "PMS-482019375" - what the sender gives the buyer to track the parcel.
const generateTrackingNumber = () => `PMS-${crypto.randomInt(100000000, 1000000000)}`;

// 4-digit code the recipient tells the driver at the door, so a parcel
// cannot be marked "delivered" without really meeting the recipient.
const generateConfirmationCode = () => String(crypto.randomInt(0, 10000)).padStart(4, '0');

const isValidTrackingNumber = (value) => typeof value === 'string' && /^PMS-\d{9}$/.test(value);

module.exports = { generateTrackingNumber, generateConfirmationCode, isValidTrackingNumber };
