// routes/addressRoutes.js
// Pickup addresses belong to senders, so: logged in AND role sender.

const express = require('express');
const {
    getMyAddresses,
    getMyAddress,
    createAddress,
    updateAddress,
    deleteAddress
} = require('../controllers/addressController');
const { verifySession, verifyRole } = require('../middlewares/authMiddlewares');

const addressRouter = express.Router();

addressRouter.use(verifySession, verifyRole('sender'));

addressRouter.get('/', getMyAddresses);
addressRouter.post('/', createAddress);
addressRouter.get('/:id', getMyAddress);
addressRouter.put('/:id', updateAddress);
addressRouter.delete('/:id', deleteAddress);

module.exports = addressRouter;
