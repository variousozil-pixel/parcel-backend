// utils/cookieOptions.js
// One place for the session cookie's name and security flags, so login and
// logout always use exactly the same settings.

const SESSION_COOKIE_NAME = 'sid';

// How long a session lasts (minutes). Default: 60.
const sessionMinutes = () => Number(process.env.SESSION_TTL_MINUTES) || 60;

const sessionCookieOptions = () => ({
    httpOnly: true,     // JavaScript in the browser cannot read it -> XSS cannot steal it
    secure: process.env.COOKIE_SECURE === 'true', // only sent over HTTPS (turned on with HTTPS)
    sameSite: 'strict', // not sent with requests from other websites -> protects against CSRF
    maxAge: sessionMinutes() * 60 * 1000 // browser deletes it when the session expires
});

module.exports = { SESSION_COOKIE_NAME, sessionMinutes, sessionCookieOptions };
