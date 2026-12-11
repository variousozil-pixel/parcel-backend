// routes/userRoutes.js
// A logged-in user managing their OWN account. Any role may use these.
// (View your account: GET /api/v1/auth/me)

const express = require('express');
const { updateMyProfile, changeMyPassword } = require('../controllers/userController');
const { verifySession } = require('../middlewares/authMiddlewares');

const userRouter = express.Router();

// Must be logged in for everything below
userRouter.use(verifySession);

userRouter.patch('/me', updateMyProfile);
userRouter.patch('/me/password', changeMyPassword);

module.exports = userRouter;
