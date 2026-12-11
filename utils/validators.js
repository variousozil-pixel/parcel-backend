// utils/validators.js
// Small, reusable input-checking functions. They are "pure" (no database, no req/res),
// which makes them easy to unit test (see tests/validators.test.js).
// Based on the lab's validators, with a few additions for this project.

// Trim spaces. Used for names, cities, etc.
const cleanText = (value) => (typeof value === 'string' ? value.trim() : '');

// Trim + lowercase. Used for emails so "Sara@X.com" and "sara@x.com" are the same account.
const sanitizeEmail = (value) => cleanText(value).toLowerCase();

const isValidEmail = (email) => {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return typeof email === 'string' && email.length <= 255 && emailRegex.test(email);
};

// Password policy: 8+ characters with upper, lower, number and special character.
const isStrongPassword = (password) => {
    if (typeof password !== 'string' || password.length > 72) return false; // bcrypt reads max 72 bytes
    const passRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/;
    return passRegex.test(password);
};

// Egyptian-style phone: optional +, then 8 to 15 digits.
const isValidPhone = (phone) => typeof phone === 'string' && /^\+?\d{8,15}$/.test(phone);

// Text between min and max characters after trimming.
const isValidText = (value, min, max) => {
    const text = cleanText(value);
    return text.length >= min && text.length <= max;
};

// Positive whole number, e.g. an id from the URL: "/parcels/5".
const toPositiveInt = (value) => {
    const n = Number(value);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
};

// Returns the first error message found, or null if everything is valid.
const validateRegistration = ({ name, email, password, phone }) => {
    if (!isValidText(name, 2, 100)) return 'Name must be 2 to 100 characters';
    if (!isValidEmail(email)) return 'Please enter a valid email address';
    if (!isStrongPassword(password)) {
        return 'Password must have 8+ characters with upper case, lower case, a number and a special character';
    }
    if (phone && !isValidPhone(phone)) return 'Phone must be 8 to 15 digits';
    return null;
};

// Checks a pickup address. Returns the first error message, or null if valid.
const validateAddress = ({ label, governorate, city, street, building, contactPhone }) => {
    if (!isValidText(label, 2, 50)) return 'Label must be 2 to 50 characters (e.g. Home, Shop)';
    if (!isValidText(governorate, 2, 50)) return 'Governorate must be 2 to 50 characters';
    if (!isValidText(city, 2, 100)) return 'City must be 2 to 100 characters';
    if (!isValidText(street, 3, 255)) return 'Street must be 3 to 255 characters';
    if (!isValidText(building, 1, 100)) return 'Building must be 1 to 100 characters';
    if (!isValidPhone(contactPhone)) return 'Contact phone must be 8 to 15 digits';
    return null;
};

// Checks the buyer's (recipient's) details when booking a shipment.
const validateRecipient = ({ name, phone, governorate, city, street, building }) => {
    if (!isValidText(name, 2, 100)) return 'Recipient name must be 2 to 100 characters';
    if (!isValidPhone(phone)) return 'Recipient phone must be 8 to 15 digits';
    if (!isValidText(governorate, 2, 50)) return 'Recipient governorate must be 2 to 50 characters';
    if (!isValidText(city, 2, 100)) return 'Recipient city must be 2 to 100 characters';
    if (!isValidText(street, 3, 255)) return 'Recipient street must be 3 to 255 characters';
    if (!isValidText(building, 1, 100)) return 'Recipient building must be 1 to 100 characters';
    return null;
};

// Seal number printed on the company's tamper-proof bag, e.g. "SEAL-00123".
const isValidSealNumber = (value) => typeof value === 'string' && /^[A-Za-z0-9-]{4,30}$/.test(value);

module.exports = {
    cleanText,
    sanitizeEmail,
    isValidEmail,
    isStrongPassword,
    isValidPhone,
    isValidText,
    toPositiveInt,
    validateRegistration,
    validateAddress,
    validateRecipient,
    isValidSealNumber
};
