// Minimal protobuf binary writer (the subset this driver needs).
//
// Why hand-written: the write path's hot loop lives in the WebAssembly encoder
// (`wasm/src/lib.rs`), so the only structures still serialized in TypeScript are the small
// per-call ones — `RequestHeader` (dbname + basic auth + timezone) and the empty-body
// framing of a request. A general protobuf runtime would pull ~1 MB of descriptors and
// reflective encoding into every request for messages that are a few dozen bytes.
/** A protobuf wire type. */
export const WireType = {
    Varint: 0,
    Fixed64: 1,
    LengthDelimited: 2,
    Fixed32: 5,
};
/**
 * Growable protobuf writer.
 *
 * Writes little-endian protobuf wire format (varints, length-delimited fields). Not a general
 * implementation: it has no reflection, no unknown-field handling and no string interning —
 * callers pass raw UTF-8 bytes.
 */
export class ProtoWriter {
    buffer;
    position = 0;
    constructor(capacity = 64) {
        this.buffer = new Uint8Array(capacity);
    }
    /** Reserve room for `extra` more bytes, doubling the buffer as needed. */
    ensure(extra) {
        const needed = this.position + extra;
        if (needed <= this.buffer.length)
            return;
        let next = this.buffer.length * 2;
        while (next < needed)
            next *= 2;
        const grown = new Uint8Array(next);
        grown.set(this.buffer.subarray(0, this.position));
        this.buffer = grown;
    }
    /** Write a single raw byte. */
    byte(value) {
        this.ensure(1);
        this.buffer[this.position] = value & 0xff;
        this.position += 1;
        return this;
    }
    /** Write an unsigned varint. */
    varint(value) {
        if (!Number.isFinite(value) || value < 0) {
            throw new RangeError(`ProtoWriter.varint expects a non-negative safe integer, got ${value}`);
        }
        let remaining = value;
        this.ensure(10);
        while (remaining >= 0x80) {
            this.buffer[this.position] = (remaining & 0x7f) | 0x80;
            this.position += 1;
            remaining = Math.floor(remaining / 128);
        }
        this.buffer[this.position] = remaining;
        this.position += 1;
        return this;
    }
    /** Write a field tag (`fieldNumber` + wire type). */
    tag(fieldNumber, wireType) {
        return this.varint((fieldNumber << 3) | wireType);
    }
    /** Write a length-delimited field from raw bytes. */
    bytesField(fieldNumber, bytes) {
        this.tag(fieldNumber, WireType.LengthDelimited);
        this.varint(bytes.length);
        this.raw(bytes);
        return this;
    }
    /** Write a varint field. */
    varintField(fieldNumber, value) {
        this.tag(fieldNumber, WireType.Varint);
        return this.varint(value);
    }
    /** Write a nested message field; `body` is the already-encoded child message. */
    messageField(fieldNumber, body) {
        return this.bytesField(fieldNumber, body);
    }
    /** Append raw bytes without a tag or length prefix. */
    raw(bytes) {
        this.ensure(bytes.length);
        this.buffer.set(bytes, this.position);
        this.position += bytes.length;
        return this;
    }
    /** Number of bytes written so far. */
    get length() {
        return this.position;
    }
    /** Return the written bytes as a view (valid until the next write). */
    finish() {
        return this.buffer.subarray(0, this.position);
    }
}
/** Number of bytes a varint for `value` occupies. */
export function varintLength(value) {
    if (value < 0)
        throw new RangeError(`varintLength expects a non-negative value, got ${value}`);
    let remaining = value;
    let length = 1;
    while (remaining >= 0x80) {
        remaining = Math.floor(remaining / 128);
        length += 1;
    }
    return length;
}
//# sourceMappingURL=writer.js.map