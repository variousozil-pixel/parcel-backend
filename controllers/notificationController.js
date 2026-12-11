// controllers/notificationController.js
// "Live" updates with plain HTTP (the module does not allow WebSockets).
// Each page asks this endpoint every few seconds (polling):
//
//   GET /api/v1/notifications              -> { latestId, updates: [] }   (first call: start from now)
//   GET /api/v1/notifications?after=120    -> { latestId, updates: [...] } (changes since id 120)
//
// The browser keeps latestId and sends it back next time, so it never gets
// the same update twice and never misses one.

const shipmentModel = require('../models/shipmentModel');

const getUpdates = async (req, res) => {
    // No "after" yet: this page just opened, so start from the newest change
    if (req.query.after === undefined) {
        const latestId = await shipmentModel.getLatestHistoryId();
        return res.status(200).json({ latestId, updates: [] });
    }

    const afterId = Number(req.query.after);
    if (!Number.isInteger(afterId) || afterId < 0) {
        return res.status(400).json({ message: 'after must be a whole number of 0 or more' });
    }

    const updates = await shipmentModel.findUpdatesSince(afterId, req.user);
    // Move the pointer even if none of the new changes were for this user
    const latestId = Math.max(afterId, await shipmentModel.getLatestHistoryId());
    return res.status(200).json({ latestId, updates });
};

module.exports = { getUpdates };
