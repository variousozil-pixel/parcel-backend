// utils/wsFrames.js
// Reading and writing WebSocket "frames" (the WebSocket protocol, RFC 6455).
//
// After the handshake, the browser and server stop speaking HTTP. Every message is
// wrapped in a small binary "frame":
//
//   byte 0:  FIN bit (1 = last piece of the message) + OPCODE (what kind of frame)
//   byte 1:  MASK bit (1 = payload is masked) + payload length (0-125, or 126 / 127)
//   next:    extended length (2 or 8 bytes) if length was 126 or 127
//   next:    4-byte masking key (only in frames sent BY THE BROWSER)
//   rest:    the payload (our JSON text)
//
// Browsers MUST mask what they send; servers must NOT mask what they send.
// These functions are "pure" (no network), so they are easy to unit test.

const crypto = require('crypto');

// Fixed value from the WebSocket standard, used in the handshake.
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

const OPCODES = {
    CONTINUATION: 0x0,
    TEXT: 0x1,
    BINARY: 0x2,
    CLOSE: 0x8,
    PING: 0x9,
    PONG: 0xA
};

// Handshake: the server proves it understood the request by hashing the
// browser's Sec-WebSocket-Key together with the GUID (SHA-1, then Base64).
function createAcceptValue(secWebSocketKey) {
    return crypto
        .createHash('sha1')
        .update(secWebSocketKey + WS_GUID)
        .digest('base64');
}

// Build one complete, unmasked frame (server -> browser).
function encodeFrame(opcode, payload = Buffer.alloc(0)) {
    const length = payload.length;
    let header;

    if (length < 126) {
        header = Buffer.alloc(2);
        header[1] = length;
    } else if (length < 65536) {
        header = Buffer.alloc(4);
        header[1] = 126;
        header.writeUInt16BE(length, 2);
    } else {
        header = Buffer.alloc(10);
        header[1] = 127;
        header.writeBigUInt64BE(BigInt(length), 2);
    }

    header[0] = 0x80 | opcode; // 0x80 = FIN bit: this is the whole message
    return Buffer.concat([header, payload]);
}

// Text frame from a string (we send JSON text).
function encodeTextFrame(text) {
    return encodeFrame(OPCODES.TEXT, Buffer.from(text, 'utf8'));
}

// Close frame with a status code, e.g. 1000 = normal close, 1008 = policy violation.
function encodeCloseFrame(code = 1000) {
    const payload = Buffer.alloc(2);
    payload.writeUInt16BE(code, 0);
    return encodeFrame(OPCODES.CLOSE, payload);
}

// Try to read ONE frame from the start of `buffer`.
// Network data can arrive in pieces, so:
//   - returns null if the buffer does not hold a full frame yet (wait for more data)
//   - returns { fin, opcode, payload, bytesUsed } when a full frame is available
//   - throws an Error with a `closeCode` if the frame breaks the rules
function decodeFrame(buffer, maxPayload = 1024) {
    if (buffer.length < 2) return null;

    const fin = (buffer[0] & 0x80) !== 0;
    const opcode = buffer[0] & 0x0f;
    const masked = (buffer[1] & 0x80) !== 0;
    let length = buffer[1] & 0x7f;
    let offset = 2;

    if ((buffer[0] & 0x70) !== 0) {
        throw protocolError('Reserved bits must be 0', 1002);
    }
    if (!masked) {
        throw protocolError('Frames from the browser must be masked', 1002);
    }

    if (length === 126) {
        if (buffer.length < 4) return null;
        length = buffer.readUInt16BE(2);
        offset = 4;
    } else if (length === 127) {
        if (buffer.length < 10) return null;
        const big = buffer.readBigUInt64BE(2);
        if (big > BigInt(maxPayload)) {
            throw protocolError('Message too big', 1009);
        }
        length = Number(big);
        offset = 10;
    }

    if (length > maxPayload) {
        throw protocolError('Message too big', 1009);
    }

    if (buffer.length < offset + 4 + length) return null; // not all here yet

    const mask = buffer.subarray(offset, offset + 4);
    offset += 4;

    // Unmask: XOR each payload byte with one of the 4 mask bytes, in turn.
    const payload = Buffer.alloc(length);
    for (let i = 0; i < length; i++) {
        payload[i] = buffer[offset + i] ^ mask[i % 4];
    }

    return { fin, opcode, payload, bytesUsed: offset + length };
}

function protocolError(message, closeCode) {
    const error = new Error(message);
    error.closeCode = closeCode;
    return error;
}

module.exports = {
    OPCODES,
    createAcceptValue,
    encodeFrame,
    encodeTextFrame,
    encodeCloseFrame,
    decodeFrame
};
