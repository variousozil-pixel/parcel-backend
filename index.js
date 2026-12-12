// index.js
// Builds the Express app, like the lab template: middleware first, then routes.
// Changes from the template:
//   - the strict rate limit (5 per 15 min) now only protects login/register;
//     the whole API gets a relaxed limit instead, so normal use is not blocked
//   - JSON bodies are limited to 10kb and compressed bodies are refused (Node2Shell)
//   - routes use the versioned /api/v1 prefix (Lecture 3)
//   - a 404 handler and an error handler are added at the end

const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const dotenv = require('dotenv');
dotenv.config();

const authRouter = require('./routes/authRoutes');
const userRouter = require('./routes/userRoutes');
const adminRouter = require('./routes/adminRoutes');
const addressRouter = require('./routes/addressRoutes');
const pricingRouter = require('./routes/pricingRoutes');
const shipmentRouter = require('./routes/shipmentRoutes');
const trackingRouter = require('./routes/trackingRoutes');
const driverRouter = require('./routes/driverRoutes');
const warehouseRouter = require('./routes/warehouseRoutes');
const notificationRouter = require('./routes/notificationRoutes');
const locationRouter = require('./routes/locationRoutes');
const { apiLimiter } = require('./middlewares/rateLimiters');
const { notFound, errorHandler } = require('./middlewares/errorHandler');
const { securityHeaders } = require('./middlewares/securityHeaders');

// Create an instance of the Express application
const app = express();

// Do not advertise that we use Express
app.disable('x-powered-by');

// When hosted, HTTPS is handled by the hosting platform's proxy in front of
// the app. TRUST_PROXY=1 tells Express to trust its X-Forwarded-* headers, so
// req.secure and req.ip (used by rate limiting and the security log) are right.
if (process.env.TRUST_PROXY === '1') {
  app.set('trust proxy', 1);
}

// Security headers on every response (CSP, no framing, HSTS on HTTPS)
app.use(securityHeaders);

// Parse JSON request bodies (max 10kb, no compressed bodies)
app.use(express.json({ limit: '10kb', inflate: false }));

// Only our frontend may call the API from a browser, with cookies (Lab 11)
app.use(cors({
  origin: process.env.FRONTEND_ORIGIN || 'http://127.0.0.1:5500',
  credentials: true
}));

app.use(cookieParser());
app.use('/api', apiLimiter);

// Routes
app.get('/api/v1/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/users', userRouter);
app.use('/api/v1/admin', adminRouter);
app.use('/api/v1/addresses', addressRouter);
app.use('/api/v1/pricing', pricingRouter);
app.use('/api/v1/shipments', shipmentRouter);
app.use('/api/v1/track', trackingRouter);
app.use('/api/v1/locations', locationRouter);
app.use('/api/v1/driver', driverRouter);
app.use('/api/v1/warehouse', warehouseRouter);
app.use('/api/v1/notifications', notificationRouter);

// The website itself: the backend serves the frontend folder, so pages and
// API share one HTTPS address (the secure SameSite cookie then just works).
if (process.env.FRONTEND_DIR) {
  app.use(express.static(path.resolve(process.env.FRONTEND_DIR), { extensions: ['html'] }));
}

// Nothing matched -> 404, then the error handler (always last)
app.use(notFound);
app.use(errorHandler);

module.exports = {
  app,
};
