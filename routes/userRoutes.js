// routes/userRoutes.js
// Every user-management route is admin only (verifyAdmin = logged in + role admin).

const express = require('express');
const {
    getAllUsers,
    getUserById,
    createStaffUser,
    updateUserStatus
} = require('../controllers/userController');
const { verifyAdmin } = require('../middlewares/authMiddlewares');

const userRouter = express.Router();

// List users (optional filter: ?role=driver)
userRouter.get('/', verifyAdmin, getAllUsers);

// Create a driver, warehouse staff or admin account
userRouter.post('/', verifyAdmin, createStaffUser);

// Get one user
userRouter.get('/:id', verifyAdmin, getUserById);

// Activate or deactivate an account
userRouter.patch('/:id/status', verifyAdmin, updateUserStatus);

module.exports = userRouter;
