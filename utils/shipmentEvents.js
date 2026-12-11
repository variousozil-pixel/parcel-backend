// utils/shipmentEvents.js
// When a parcel's status changes, controllers call notifyStatusChange().
// The live-updates WebSocket server (utils/liveUpdates.js) listens with
// shipmentEvents.on('status', ...) and pushes the change to browsers.
// Uses Node's built-in EventEmitter, so controllers don't need to know
// anything about WebSockets.

const { EventEmitter } = require('events');

const shipmentEvents = new EventEmitter();

// shipment = the shipment row from the database (before the change)
const notifyStatusChange = (shipment, status) => {
    shipmentEvents.emit('status', {
        trackingNumber: shipment.tracking_number,
        senderId: shipment.sender_id,
        status,
        at: new Date().toISOString()
    });
};

module.exports = { shipmentEvents, notifyStatusChange };
