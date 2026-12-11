// utils/liveUpdates.js
// Our own small WebSocket server, built only with Node's built-in modules
// (http/https + crypto, frames in utils/wsFrames.js). It pushes LIVE parcel
// status changes to browsers, so pages update without refreshing.
//
// Who gets what:
//   - Anyone on the public tracking page connects to  /ws?track=PMS-123456789
//     and only receives updates for THAT parcel (status only - public info).
//   - A logged-in sender gets updates for all of their own parcels.
//   - Logged-in admins and warehouse staff get every update (live dashboard).
//
// How a WebSocket starts:
//   1. The browser sends a normal HTTP GET with "Upgrade: websocket".
//   2. Node fires an 'upgrade' event on the server (Express is not used for this).
//   3. We check the request, the Origin and (if present) the session cookie.
//   4. We reply "101 Switching Protocols" - from then on the connection stays
//      open and both sides talk in WebSocket frames.
// The browser never needs to send us data, so we only answer ping/close frames.

const {
    OPCODES,
    createAcceptValue,
    encodeFrame,
    encodeTextFrame,
    encodeCloseFrame,
    decodeFrame
} = require('./wsFrames');
const sessionModel = require('../models/sessionModel');
const { hashToken, isWellFormedToken } = require('./sessionToken');
const { SESSION_COOKIE_NAME } = require('./cookieOptions');
const { isValidTrackingNumber } = require('./trackingCodes');
const { shipmentEvents } = require('./shipmentEvents');

const HEARTBEAT_MS = 30000;   // ping every client every 30 seconds
const MAX_FRAME_BYTES = 1024; // browsers only send tiny control frames
const MAX_CLIENTS = 500;      // simple protection against too many open sockets

// "a=1; sid=abc" -> { a: '1', sid: 'abc' }   (cookie-parser does not run for upgrades)
function parseCookies(header = '') {
    const cookies = {};
    for (const part of header.split(';')) {
        const index = part.indexOf('=');
        if (index === -1) continue;
        const name = part.slice(0, index).trim();
        if (name) cookies[name] = part.slice(index + 1).trim();
    }
    return cookies;
}

// Same checks as verifySession: session exists, not ended, not expired, account active.
async function findUser(req) {
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE_NAME];
    if (!isWellFormedToken(token)) return null;
    const session = await sessionModel.findValidByTokenHash(hashToken(token));
    if (!session || !session.is_active) return null;
    return { id: session.user_id, role: session.role };
}

function rejectUpgrade(socket, status, message) {
    socket.write(`HTTP/1.1 ${status} ${message}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    socket.destroy();
}

function attachLiveUpdates(server, { allowedOrigins = [] } = {}) {
    const clients = new Set();

    server.on('upgrade', async (req, socket) => {
        socket.on('error', () => clients.delete(socket));
        try {
            const url = new URL(req.url, 'http://placeholder');
            if (url.pathname !== '/ws') return rejectUpgrade(socket, 404, 'Not Found');

            // 1. A real WebSocket request?
            const key = req.headers['sec-websocket-key'];
            const isWebSocket = (req.headers.upgrade || '').toLowerCase() === 'websocket';
            if (!isWebSocket || !key || req.headers['sec-websocket-version'] !== '13') {
                return rejectUpgrade(socket, 400, 'Bad Request');
            }

            // 2. Only our own frontend may connect. This stops other websites
            //    opening a socket with the user's cookie (Cross-Site WebSocket Hijacking).
            if (!allowedOrigins.includes(req.headers.origin)) {
                return rejectUpgrade(socket, 403, 'Forbidden');
            }
            if (clients.size >= MAX_CLIENTS) return rejectUpgrade(socket, 503, 'Service Unavailable');

            // 3. What does this client want to hear about?
            const track = url.searchParams.get('track');
            const user = await findUser(req);
            if (track && !isValidTrackingNumber(track)) return rejectUpgrade(socket, 400, 'Bad Request');
            if (!track && !user) return rejectUpgrade(socket, 401, 'Unauthorized');

            // 4. Accept: reply 101 with the computed accept value.
            socket.write(
                'HTTP/1.1 101 Switching Protocols\r\n' +
                'Upgrade: websocket\r\n' +
                'Connection: Upgrade\r\n' +
                `Sec-WebSocket-Accept: ${createAcceptValue(key)}\r\n\r\n`
            );
            socket.user = user;
            socket.track = track;
            socket.isAlive = true;
            clients.add(socket);
            send(socket, { type: 'connected', message: 'Live updates are on' });

            // Incoming bytes can arrive in pieces: buffer and read whole frames.
            let buffer = Buffer.alloc(0);
            socket.on('data', (chunk) => {
                buffer = Buffer.concat([buffer, chunk]);
                try {
                    let frame;
                    while ((frame = decodeFrame(buffer, MAX_FRAME_BYTES)) !== null) {
                        buffer = buffer.subarray(frame.bytesUsed);
                        handleFrame(socket, frame);
                    }
                } catch (error) {
                    close(socket, error.closeCode || 1002);
                }
            });
            socket.on('close', () => clients.delete(socket));
        } catch (error) {
            rejectUpgrade(socket, 500, 'Internal Server Error');
        }
    });

    function handleFrame(socket, frame) {
        if (frame.opcode === OPCODES.PING) socket.write(encodeFrame(OPCODES.PONG, frame.payload));
        else if (frame.opcode === OPCODES.PONG) socket.isAlive = true;
        else if (frame.opcode === OPCODES.CLOSE) close(socket, 1000);
        else close(socket, 1008); // we don't accept messages from browsers
    }

    function close(socket, code) {
        if (!socket.destroyed) socket.end(encodeCloseFrame(code));
        clients.delete(socket);
    }

    function send(socket, data) {
        if (!socket.destroyed) socket.write(encodeTextFrame(JSON.stringify(data)));
    }

    // Who should hear about this status change?
    function wantsUpdate(socket, event) {
        if (socket.track) return socket.track === event.trackingNumber;
        if (!socket.user) return false;
        if (socket.user.role === 'admin' || socket.user.role === 'warehouse') return true;
        return socket.user.role === 'sender' && socket.user.id === event.senderId;
    }

    const onStatus = (event) => {
        const message = { type: 'status', trackingNumber: event.trackingNumber, status: event.status, at: event.at };
        for (const socket of clients) {
            if (wantsUpdate(socket, event)) send(socket, message);
        }
    };
    shipmentEvents.on('status', onStatus);

    // Heartbeat: anyone who did not answer the last ping has gone (laptop closed etc.)
    const heartbeat = setInterval(() => {
        for (const socket of clients) {
            if (!socket.isAlive) {
                socket.destroy();
                clients.delete(socket);
                continue;
            }
            socket.isAlive = false;
            socket.write(encodeFrame(OPCODES.PING));
        }
    }, HEARTBEAT_MS);
    heartbeat.unref();
    server.on('close', () => {
        clearInterval(heartbeat);
        shipmentEvents.off('status', onStatus);
    });

    return { connectedCount: () => clients.size };
}

module.exports = { attachLiveUpdates, parseCookies };
