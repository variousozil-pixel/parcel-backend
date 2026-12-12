// controllers/adminController.js
// ADMIN ONLY (routes/adminRoutes.js protects every route with verifyAdmin).
//   - user management: list users, create staff accounts, activate/deactivate
//   - session monitoring: see who is logged in and force-logout a session
// Things any logged-in user can do to their OWN account live in userController.js.

const bcrypt = require('bcrypt');
const userModel = require('../models/userModel');
const sessionModel = require('../models/sessionModel');
const { logEvent } = require('../models/auditLogModel');
const { cleanText, sanitizeEmail, validateRegistration, toPositiveInt } = require('../utils/validators');

const BCRYPT_ROUNDS = 12;
const STAFF_ROLES = ['driver', 'warehouse', 'admin']; // senders register themselves
const ALL_ROLES = ['sender', ...STAFF_ROLES];

// GET /api/v1/admin/users?role=driver
const getAllUsers = async (req, res) => {
    const role = req.query.role;
    if (role && !ALL_ROLES.includes(role)) {
        return res.status(400).json({ message: `role must be one of: ${ALL_ROLES.join(', ')}` });
    }
    const users = await userModel.findAll(role || null);
    return res.status(200).json({ count: users.length, users });
};

// GET /api/v1/admin/users/:id
const getUserById = async (req, res) => {
    const id = toPositiveInt(req.params.id);
    if (!id) {
        return res.status(400).json({ message: 'User id must be a positive whole number' });
    }
    const user = await userModel.findById(id);
    if (!user) {
        return res.status(404).json({ message: 'User not found' });
    }
    return res.status(200).json({ user });
};

// POST /api/v1/admin/users  - admin creates a driver, warehouse staff or admin account
const createStaffUser = async (req, res) => {
    const name = cleanText(req.body.name);
    const email = sanitizeEmail(req.body.email);
    const phone = cleanText(req.body.phone);
    const password = req.body.password;
    const role = req.body.role;

    if (!STAFF_ROLES.includes(role)) {
        return res.status(400).json({ message: `role must be one of: ${STAFF_ROLES.join(', ')}` });
    }
    const error = validateRegistration({ name, email, password, phone });
    if (error) {
        return res.status(400).json({ message: error });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    let userId;
    try {
        userId = await userModel.create({ name, email, passwordHash, phone, role });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ message: 'An account with this email already exists' });
        }
        throw err;
    }

    await logEvent({
        userId: req.user.id,
        eventType: 'ADMIN_CREATE_USER',
        details: `Created ${role} account #${userId}`,
        ip: req.ip
    });

    return res.status(201).json({
        message: 'Account created successfully',
        user: { id: userId, name, email, phone: phone || null, role }
    });
};

// PATCH /api/v1/admin/users/:id/status  { "isActive": false }
// Deactivating is safer than deleting: their shipments and history stay intact.
const updateUserStatus = async (req, res) => {
    const id = toPositiveInt(req.params.id);
    if (!id) {
        return res.status(400).json({ message: 'User id must be a positive whole number' });
    }
    if (typeof req.body.isActive !== 'boolean') {
        return res.status(400).json({ message: 'isActive must be true or false' });
    }
    if (id === req.user.id) {
        return res.status(400).json({ message: 'You cannot change the status of your own account' });
    }

    const changed = await userModel.setActive(id, req.body.isActive);
    if (changed === 0) {
        return res.status(404).json({ message: 'User not found' });
    }

    // Deactivated -> end all their sessions straight away, so they are logged
    // out everywhere now (not when their cookie would have expired).
    if (!req.body.isActive) {
        await sessionModel.revokeAllForUser(id);
    }

    await logEvent({
        userId: req.user.id,
        eventType: req.body.isActive ? 'ADMIN_ACTIVATE_USER' : 'ADMIN_DEACTIVATE_USER',
        details: `User #${id}`,
        ip: req.ip
    });

    return res.status(200).json({
        message: req.body.isActive ? 'Account activated' : 'Account deactivated'
    });
};

// ---------- Session monitoring ----------
// Server-side sessions make this possible: the admin can see everyone who is
// logged in right now and end any session.

// GET /api/v1/admin/sessions  - all active sessions (who, from which IP and browser, since when)
const getActiveSessions = async (req, res) => {
    // isCurrent marks the admin's own session, so the page doesn't offer to end it
    const sessions = (await sessionModel.findActive())
        .map((s) => ({ ...s, isCurrent: s.id === req.user.sessionId }));
    return res.status(200).json({ count: sessions.length, sessions });
};

// PATCH /api/v1/admin/sessions/:id/revoke  - force-logout one session
const revokeSession = async (req, res) => {
    const id = toPositiveInt(req.params.id);
    if (!id) {
        return res.status(400).json({ message: 'Session id must be a positive whole number' });
    }

    const ended = await sessionModel.revoke(id);
    if (ended === 0) {
        return res.status(404).json({ message: 'No active session with this id' });
    }

    await logEvent({
        userId: req.user.id,
        eventType: 'ADMIN_REVOKE_SESSION',
        details: `Session #${id}`,
        ip: req.ip
    });
    return res.status(200).json({ message: 'Session ended. That user is now logged out.' });
};

module.exports = {
    getAllUsers,
    getUserById,
    createStaffUser,
    updateUserStatus,
    getActiveSessions,
    revokeSession
};

