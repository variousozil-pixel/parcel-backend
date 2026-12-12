// middlewares/securityHeaders.js
// Extra HTTP response headers that tell the browser to protect our pages.
// (Written by hand with res.setHeader - no extra package needed.)

const securityHeaders = (req, res, next) => {
    // Don't guess file types (stops a text file being run as a script)
    res.setHeader('X-Content-Type-Options', 'nosniff');

    // Our pages may not be shown inside another site's frame (clickjacking)
    res.setHeader('X-Frame-Options', 'DENY');

    // Don't send our URLs (which can contain tracking numbers) to other sites
    res.setHeader('Referrer-Policy', 'no-referrer');

    // Content Security Policy: scripts only from our own server, styles only
    // from us and the Bootstrap CDN, and no inline scripts. Even if someone
    // managed to inject HTML, the browser would refuse to run their script.
    res.setHeader('Content-Security-Policy', [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' https://cdn.jsdelivr.net",
        "img-src 'self' data:",
        "connect-src 'self'",
        "frame-ancestors 'none'",
        "base-uri 'self'",
        "form-action 'self'"
    ].join('; '));

    // On HTTPS: tell the browser to always use HTTPS for this site (HSTS)
    if (req.secure) {
        res.setHeader('Strict-Transport-Security', 'max-age=15552000');
    }
    next();
};

module.exports = { securityHeaders };
