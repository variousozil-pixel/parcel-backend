// middlewares/rateLimiters.js
// Rate limiting (Lecture 9, Lab 9): stop one client sending unlimited requests.
// express-rate-limit uses a FIXED WINDOW: count requests per IP for 15 minutes, then reset.
//
// The lab applied "5 requests per 15 minutes" to EVERY route, which locked users out of
// the whole app after a few clicks. Here we use two limiters:
//   - a strict one only on login (stops password guessing / brute force)
//   - a relaxed one for the whole API (stops flooding)

const rateLimit = require('express-rate-limit');

const FIFTEEN_MINUTES = 15 * 60 * 1000;

const loginLimiter = rateLimit({
    windowMs: FIFTEEN_MINUTES,
    limit: 20, // 20 login/register attempts per IP per 15 minutes
    standardHeaders: true, // tells the client how many tries are left (RateLimit-* headers)
    legacyHeaders: false,
    message: { message: 'Too many login attempts. Please try again in 15 minutes.' }
});

const apiLimiter = rateLimit({
    windowMs: FIFTEEN_MINUTES,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: 'Too many requests. Please slow down.' }
});

module.exports = { loginLimiter, apiLimiter };
