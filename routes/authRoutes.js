// routes/authRoutes.js
const express = require('express');
const {
    registerUser,
    loginUser,
    logoutUser,
    getMe
} = require('../controllers/authController');
const { verifySession } = require('../middlewares/authMiddlewares');
const { loginLimiter } = require('../middlewares/rateLimiters');

const authRouter = express.Router();

// Register a new sender account (strict rate limit)
authRouter.post('/register', loginLimiter, registerUser);

// Login (strict rate limit: stops password guessing)
authRouter.post('/login', loginLimiter, loginUser);

// Logout
authRouter.post('/logout', verifySession, logoutUser);

// Who am I? (used by the frontend to check the login)
authRouter.get('/me', verifySession, getMe);

module.exports = authRouter;
