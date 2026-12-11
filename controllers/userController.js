// controllers/userController.js
// User management - ADMIN ONLY (the routes check this with verifyAdmin).
// Replaces the template's userController, which had SQL injection in
// update/delete, stored new passwords without hashing and returned password hashes.

const bcrypt = require('bcrypt');
const userModel = require('../models/userModel');
const sessionModel = require('../models/sessionModel');
const { logEvent } = require('../models/auditLogModel');
const { cleanText, sanitizeEmail, validateRegistration, toPositiveInt } = require('../utils/validators');

const BCRYPT_ROUNDS = 12;
const STAFF_ROLES = ['driver', 'warehouse', 'admin']; // senders register themselves
const ALL_ROLES = ['sender', ...STAFF_ROLES];

// GET /api/v1/users?role=driver
const getAllUsers = async (req, res) => {
    const role = req.query.role;
    if (role && !ALL_ROLES.includes(role)) {
        return res.status(400).json({ message: `role must be one of: ${ALL_ROLES.join(', ')}` });
    }
    const users = await userModel.findAll(role || null);
    return res.status(200).json({ count: users.length, users });
};

// GET /api/v1/users/:id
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

// POST /api/v1/users  - admin creates a driver, warehouse staff or admin account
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

// PATCH /api/v1/users/:id/status  { "isActive": false }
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

module.exports = {
    getAllUsers,
    getUserById,
    createStaffUser,
    updateUserStatus
};
