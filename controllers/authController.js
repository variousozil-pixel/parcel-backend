// controllers/authController.js
// CONTROLLER layer (MVC): reads the request, calls the model, sends the response.
// No SQL here - that lives in models/userModel.js.
//
// Note: we use Express 5. If an async function here throws, Express 5 automatically
// passes the error to errorHandler.js, so we only need try/catch where we want a
// SPECIAL response (like 409 for a duplicate email).

const bcrypt = require('bcrypt');
const userModel = require('../models/userModel');
const { logEvent } = require('../models/auditLogModel');
const sessionModel = require('../models/sessionModel');
const { generateSessionToken } = require('../utils/sessionToken');
const { SESSION_COOKIE_NAME, sessionMinutes, sessionCookieOptions } = require('../utils/cookieOptions');
const { cleanText, sanitizeEmail, validateRegistration } = require('../utils/validators');

const BCRYPT_ROUNDS = 12;      // Lab 8: cost factor 12 = 2^12 hashing rounds
const MAX_FAILED_LOGINS = 5;   // lock the account after 5 wrong passwords in a row
const LOCK_MINUTES = 15;

// Creates a brand-new server-side session and puts its ID in the cookie.
// A NEW session is made on every login, never re-used (protects against
// session fixation). The database stores only the hash of the ID.
async function startSession(req, res, userId) {
    const { token, tokenHash } = generateSessionToken();
    await sessionModel.create({
        userId,
        tokenHash,
        minutes: sessionMinutes(),
        ip: req.ip,
        userAgent: (req.get('user-agent') || '').slice(0, 255)
    });
    res.cookie(SESSION_COOKIE_NAME, token, sessionCookieOptions());
}

// POST /api/v1/auth/register  - senders sign themselves up
const registerUser = async (req, res) => {
    const name = cleanText(req.body.name);
    const email = sanitizeEmail(req.body.email);
    const phone = cleanText(req.body.phone);
    const password = req.body.password; // never trim or change a password

    // 1. Validate on the server (browser checks can be skipped by an attacker)
    const error = validateRegistration({ name, email, password, phone });
    if (error) {
        return res.status(400).json({ message: error });
    }

    // 2. Hash the password. bcrypt adds a random salt, so two users with the
    //    same password still get different hashes.
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    // 3. Save the user. Role is ALWAYS 'sender' here - nobody can sign up as
    //    a driver or admin (principle of least privilege).
    let userId;
    try {
        userId = await userModel.create({ name, email, passwordHash, phone, role: 'sender' });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'An account with this email already exists' });
        }
        throw err; // anything else -> errorHandler (500)
    }

    await logEvent({ userId, eventType: 'REGISTER', details: 'New sender account', ip: req.ip });

    // 4. Log them straight in: start a session. The session ID only travels in the
    //    HttpOnly cookie, never in the JSON body, so JavaScript can never read it.
    await startSession(req, res, userId);

    return res.status(201).json({
        message: 'Account created successfully',
        user: { id: userId, name, email, role: 'sender' }
    });
};

// POST /api/v1/auth/login
const loginUser = async (req, res) => {
    const email = sanitizeEmail(req.body.email);
    const password = req.body.password;

    if (!email || typeof password !== 'string' || !password) {
        return res.status(400).json({ message: 'Please enter your email and password' });
    }

    const user = await userModel.findByEmailWithSecrets(email);

    // Same message for "no such email" and "wrong password", so an attacker
    // cannot use the login form to find out which emails are registered.
    const invalidMessage = 'Invalid email or password';

    if (!user) {
        await logEvent({ eventType: 'LOGIN_FAILED', details: `Unknown email: ${email}`, ip: req.ip });
        return res.status(401).json({ message: invalidMessage });
    }

    // Account lockout: still locked?
    if (user.locked_until && new Date(user.locked_until) > new Date()) {
        await logEvent({ userId: user.id, eventType: 'LOGIN_BLOCKED', details: 'Account locked', ip: req.ip });
        return res.status(423).json({ message: `Too many failed attempts. Try again in ${LOCK_MINUTES} minutes.` });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);

    if (!isMatch) {
        await userModel.recordFailedLogin(user.id);
        const attempts = user.failed_login_attempts + 1;

        if (attempts >= MAX_FAILED_LOGINS) {
            await userModel.lockAccount(user.id, LOCK_MINUTES);
            await logEvent({ userId: user.id, eventType: 'ACCOUNT_LOCKED', details: `${attempts} failed attempts`, ip: req.ip });
            return res.status(423).json({ message: `Too many failed attempts. Try again in ${LOCK_MINUTES} minutes.` });
        }

        await logEvent({ userId: user.id, eventType: 'LOGIN_FAILED', details: `Wrong password (attempt ${attempts})`, ip: req.ip });
        return res.status(401).json({ message: invalidMessage });
    }

    // Only say "deactivated" AFTER the password is correct. If we said it
    // earlier, anyone could type a random password and find out that an
    // email is registered (account enumeration).
    if (!user.is_active) {
        await logEvent({ userId: user.id, eventType: 'LOGIN_BLOCKED', details: 'Account deactivated', ip: req.ip });
        return res.status(403).json({ message: 'This account has been deactivated. Please contact support.' });
    }

    // Success
    await userModel.resetFailedLogins(user.id);
    await logEvent({ userId: user.id, eventType: 'LOGIN_SUCCESS', ip: req.ip });

    await startSession(req, res, user.id);

    return res.status(200).json({
        message: 'Logged in successfully',
        user: { id: user.id, name: user.name, email: user.email, role: user.role }
    });
};

// POST /api/v1/auth/logout
// Ends the session ON THE SERVER (so the old cookie is useless even if copied),
// then deletes the cookie in the browser.
const logoutUser = async (req, res) => {
    await sessionModel.revoke(req.user.sessionId);

    // clearCookie must use the same options the cookie was set with (minus maxAge)
    const { maxAge, ...options } = sessionCookieOptions();
    res.clearCookie(SESSION_COOKIE_NAME, options);

    await logEvent({ userId: req.user.id, eventType: 'LOGOUT', ip: req.ip });
    return res.status(200).json({ message: 'Logged out successfully' });
};

// GET /api/v1/auth/me  - "who am I?" (the lab frontend called this, but it did not exist)
const getMe = async (req, res) => {
    const user = await userModel.findById(req.user.id);
    if (!user) {
        return res.status(404).json({ message: 'User not found' });
    }
    return res.status(200).json({ user });
};

module.exports = { registerUser, loginUser, logoutUser, getMe };
