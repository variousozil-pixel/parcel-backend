// controllers/sessionController.js
// Session monitoring - ADMIN ONLY. This is what server-side sessions make possible:
// the admin can see everyone who is logged in right now and end any session.

const sessionModel = require('../models/sessionModel');
const { logEvent } = require('../models/auditLogModel');
const { toPositiveInt } = require('../utils/validators');

// GET /api/v1/sessions  - all active sessions (who, from which IP and browser, since when)
const getActiveSessions = async (req, res) => {
    const sessions = await sessionModel.findActive();
    return res.status(200).json({ count: sessions.length, sessions });
};

// PATCH /api/v1/sessions/:id/revoke  - force-logout one session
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

module.exports = { getActiveSessions, revokeSession };
