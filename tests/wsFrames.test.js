// tests/wsFrames.test.js
// Unit tests for our WebSocket frame code (run with: npm test).

const test = require('node:test');
const assert = require('node:assert');
const {
    OPCODES,
    createAcceptValue,
    encodeTextFrame,
    encodeCloseFrame,
    decodeFrame
} = require('../utils/wsFrames');

// Builds a MASKED frame the way a browser would, so we can test decoding.
function browserFrame(opcode, payload, mask = Buffer.from([1, 2, 3, 4])) {
    const header = payload.length < 126 ? Buffer.from([0x80 | opcode, 0x80 | payload.length])
        : Buffer.concat([Buffer.from([0x80 | opcode, 0x80 | 126]), Buffer.from([payload.length >> 8, payload.length & 255])]);
    const masked = Buffer.from(payload.map((byte, i) => byte ^ mask[i % 4]));
    return Buffer.concat([header, mask, masked]);
}

test('handshake accept value matches the example in the WebSocket standard', () => {
    // RFC 6455, section 1.3
    assert.strictEqual(createAcceptValue('dGhlIHNhbXBsZSBub25jZQ=='), 's3pPLMBiTxaQ9kYGzzhZRbK+xOo=');
});

test('a short text frame has a 2-byte header and the text', () => {
    const frame = encodeTextFrame('hi');
    assert.deepStrictEqual([...frame], [0x81, 2, 0x68, 0x69]); // 0x81 = FIN + TEXT
});

test('a 200-byte message uses the 2-byte extended length', () => {
    const frame = encodeTextFrame('a'.repeat(200));
    assert.strictEqual(frame[1], 126);
    assert.strictEqual(frame.readUInt16BE(2), 200);
    assert.strictEqual(frame.length, 4 + 200);
});

test('close frame carries the status code', () => {
    const frame = encodeCloseFrame(1008);
    assert.strictEqual(frame[0], 0x88); // FIN + CLOSE
    assert.strictEqual(frame.readUInt16BE(2), 1008);
});

test('decodeFrame unmasks a frame sent by the browser', () => {
    const result = decodeFrame(browserFrame(OPCODES.TEXT, Buffer.from('hello')));
    assert.strictEqual(result.opcode, OPCODES.TEXT);
    assert.strictEqual(result.payload.toString(), 'hello');
    assert.strictEqual(result.fin, true);
});

test('decodeFrame waits (returns null) when only part of a frame has arrived', () => {
    const full = browserFrame(OPCODES.TEXT, Buffer.from('hello'));
    assert.strictEqual(decodeFrame(full.subarray(0, 1)), null);
    assert.strictEqual(decodeFrame(full.subarray(0, 7)), null);
});

test('decodeFrame rejects unmasked frames from the browser', () => {
    assert.throws(() => decodeFrame(Buffer.from([0x81, 0x02, 0x68, 0x69])), { closeCode: 1002 });
});

test('decodeFrame rejects messages bigger than the limit', () => {
    const big = browserFrame(OPCODES.TEXT, Buffer.alloc(300));
    assert.throws(() => decodeFrame(big, 100), { closeCode: 1009 });
});
