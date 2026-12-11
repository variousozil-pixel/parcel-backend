// controllers/userController.js
// What ANY logged-in user can do to their OWN account (sender, driver,
// warehouse or admin). The id always comes from the session (req.user.id),
// never from the URL, so nobody can edit someone else's account.
// Admin-only user management is in adminController.js.

const bcrypt = require('bcrypt');
const userModel = require('../models/userModel');
const sessionModel = require('../models/sessionModel');
const { logEvent } = require('../models/auditLogModel');
const { cleanText, isValidText, isValidPhone, isStrongPassword } = require('../utils/validators');

const BCRYPT_ROUNDS = 12;

// PATCH /api/v1/users/me  { "name": "...", "phone": "..." }
const updateMyProfile = async (req, res) => {
    const name = cleanText(req.body.name);
    const phone = cleanText(req.body.phone);

    if (!isValidText(name, 2, 100)) {
        return res.status(400).json({ message: 'Name must be 2 to 100 characters' });
    }
    if (phone && !isValidPhone(phone)) {
        return res.status(400).json({ message: 'Phone must be 8 to 15 digits' });
    }

    await userModel.updateProfile(req.user.id, { name, phone });
    const user = await userModel.findById(req.user.id);
    return res.status(200).json({ message: 'Profile updated', user });
};

// PATCH /api/v1/users/me/password  { "currentPassword": "...", "newPassword": "..." }
const changeMyPassword = async (req, res) => {
    const { currentPassword, newPassword } = req.body;

    if (typeof currentPassword !== 'string' || !currentPassword) {
        return res.status(400).json({ message: 'Please enter your current password' });
    }
    if (!isStrongPassword(newPassword)) {
        return res.status(400).json({
            message: 'New password must have 8+ characters with upper case, lower case, a number and a special character'
        });
    }
    if (newPassword === currentPassword) {
        return res.status(400).json({ message: 'New password must be different from the current one' });
    }

    // Must prove it's really them: someone who finds an unlocked laptop
    // should not be able to change the password.
    const currentHash = await userModel.findPasswordHashById(req.user.id);
    const isMatch = currentHash && await bcrypt.compare(currentPassword, currentHash);
    if (!isMatch) {
        await logEvent({ userId: req.user.id, eventType: 'PASSWORD_CHANGE_FAILED', ip: req.ip });
        return res.status(401).json({ message: 'Current password is incorrect' });
    }

    const newHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
    await userModel.updatePassword(req.user.id, newHash);

    // Log out every other device, keep this one logged in.
    await sessionModel.revokeAllForUserExcept(req.user.id, req.user.sessionId);

    await logEvent({ userId: req.user.id, eventType: 'PASSWORD_CHANGED', ip: req.ip });
    return res.status(200).json({ message: 'Password changed. Other devices have been logged out.' });
};

module.exports = { updateMyProfile, changeMyPassword };
