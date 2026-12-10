// middlewares/authMiddlewares.js
// Authentication = "who are you?"   -> verifySession (401 if not logged in)
// Authorization  = "what may you do?" -> verifyRole / verifyAdmin (403 if not allowed)
//
// We use SERVER-SIDE SESSIONS: the cookie only holds a random session ID.
// The real session lives in the database, so the server can check on every
// request that it still exists, has not expired, was not ended by logout or an
// admin, and that the account is still active.

const sessionModel = require('../models/sessionModel');
const { SESSION_COOKIE_NAME } = require('../utils/cookieOptions');
const { hashToken, isWellFormedToken } = require('../utils/sessionToken');

const verifySession = async (req, res, next) => {
    const token = req.cookies[SESSION_COOKIE_NAME];

    if (!isWellFormedToken(token)) {
        return res.status(401).json({ message: "Authentication required: please log in" });
    }

    // We only ever store the hash, so look the session up by the hash.
    const session = await sessionModel.findValidByTokenHash(hashToken(token));

    if (!session) {
        return res.status(401).json({ message: "Your session has expired or was ended. Please log in again." });
    }
    if (!session.is_active) {
        return res.status(403).json({ message: "This account has been deactivated" });
    }

    await sessionModel.touch(session.session_id); // remember when it was last used

    req.user = {
        id: session.user_id,
        role: session.role,
        sessionId: session.session_id
    };
    return next();
};

// Only lets the listed roles through. Use AFTER verifySession:
//   router.get('/', verifySession, verifyRole('admin', 'warehouse'), handler)
const verifyRole = (...allowedRoles) => {
    return (req, res, next) => {
        if (!req.user || !allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                message: "Access denied: you do not have permission for this"
            });
        }
        return next();
    };
};

// Kept from the lab template's idea, but FIXED: the template called next()
// OUTSIDE the role check, so every user still reached admin routes.
// Here: logged in (verifySession) AND role admin, otherwise stop.
const verifyAdmin = [verifySession, verifyRole('admin')];

module.exports = {
    verifySession,
    verifyRole,
    verifyAdmin
};
