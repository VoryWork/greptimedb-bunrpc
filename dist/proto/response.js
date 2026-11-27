// Minimal protobuf reader for `greptime.v1.GreptimeResponse`.
//
// The write path only needs three values out of the response: the status code, the error
// message and the affected-row count. Decoding those by hand keeps the response path free of
// a protobuf runtime and, more importantly, makes "unknown field" handling explicit: any field
// this reader does not know about is skipped by wire type, so a server-side schema addition
// (more response variants) cannot break the driver.
const WIRE_VARINT = 0;
const WIRE_FIXED64 = 1;
const WIRE_LENGTH_DELIMITED = 2;
const WIRE_START_GROUP = 3;
const WIRE_END_GROUP = 4;
const WIRE_FIXED32 = 5;
class ProtoReader {
    buffer;
    position = 0;
    constructor(buffer) {
        this.buffer = buffer;
    }
    get done() {
        return this.position >= this.buffer.length;
    }
    /** Read an unsigned varint as a JS number (safe for the 32-bit counters the server returns). */
    varint() {
        let result = 0;
        let shift = 0;
        for (;;) {
            if (this.position >= this.buffer.length) {
                throw new RangeError('truncated varint in GreptimeResponse');
            }
            const byte = this.buffer[this.position];
            this.position += 1;
            result += (byte & 0x7f) * 2 ** shift;
            if ((byte & 0x80) === 0)
                return result;
            shift += 7;
            if (shift > 63)
                throw new RangeError('varint too long in GreptimeResponse');
        }
    }
    /** Read a length-delimited slice. */
    bytes() {
        const length = this.varint();
        if (this.position + length > this.buffer.length) {
            throw new RangeError('truncated length-delimited field in GreptimeResponse');
        }
        const slice = this.buffer.subarray(this.position, this.position + length);
        this.position += length;
        return slice;
    }
    /** Read the next field tag; returns `[fieldNumber, wireType]`. */
    tag() {
        const key = this.varint();
        return [Math.floor(key / 8), key & 7];
    }
    /** Skip a field of the given wire type without decoding it. */
    skip(wireType) {
        switch (wireType) {
            case WIRE_VARINT:
                this.varint();
                return;
            case WIRE_FIXED64:
                this.advance(8);
                return;
            case WIRE_LENGTH_DELIMITED:
                this.advance(this.varint());
                return;
            case WIRE_FIXED32:
                this.advance(4);
                return;
            case WIRE_START_GROUP:
                // Groups are deprecated and GreptimeDB never sends them; treat as unsupported rather
                // than silently mis-parsing the rest of the message.
                throw new RangeError('unsupported protobuf group in GreptimeResponse');
            case WIRE_END_GROUP:
                throw new RangeError('unexpected protobuf end-group in GreptimeResponse');
            default:
                throw new RangeError(`unknown protobuf wire type ${wireType} in GreptimeResponse`);
        }
    }
    advance(count) {
        if (this.position + count > this.buffer.length) {
            throw new RangeError('truncated field in GreptimeResponse');
        }
        this.position += count;
    }
    /** Remaining bytes, for recursive decoding. */
    get rest() {
        return this.buffer.subarray(this.position);
    }
}
/**
 * Decode a `greptime.v1.GreptimeResponse`.
 *
 * Layout (verified against the generated descriptors of `@greptime/ingester` 0.3.0):
 *   GreptimeResponse { header = 1 (ResponseHeader{ status = 1 (Status{ status_code = 1, err_msg = 2 }) }),
 *                      affected_rows = 2 (AffectedRows{ value = 1 }) }
 */
export function decodeGreptimeResponse(bytes) {
    let statusCode = 0;
    let errorMessage = '';
    let affectedRows = null;
    const reader = new ProtoReader(bytes);
    while (!reader.done) {
        const [fieldNumber, wireType] = reader.tag();
        if (fieldNumber === 1 && wireType === WIRE_LENGTH_DELIMITED) {
            const header = new ProtoReader(reader.bytes());
            while (!header.done) {
                const [headerField, headerWire] = header.tag();
                if (headerField === 1 && headerWire === WIRE_LENGTH_DELIMITED) {
                    const status = new ProtoReader(header.bytes());
                    while (!status.done) {
                        const [statusField, statusWire] = status.tag();
                        if (statusField === 1 && statusWire === WIRE_VARINT) {
                            statusCode = status.varint();
                        }
                        else if (statusField === 2 && statusWire === WIRE_LENGTH_DELIMITED) {
                            errorMessage = new TextDecoder().decode(status.bytes());
                        }
                        else {
                            status.skip(statusWire);
                        }
                    }
                }
                else {
                    header.skip(headerWire);
                }
            }
            continue;
        }
        if (fieldNumber === 2 && wireType === WIRE_LENGTH_DELIMITED) {
            const affected = new ProtoReader(reader.bytes());
            while (!affected.done) {
                const [affectedField, affectedWire] = affected.tag();
                if (affectedField === 1 && affectedWire === WIRE_VARINT) {
                    affectedRows = affected.varint();
                }
                else {
                    affected.skip(affectedWire);
                }
            }
            continue;
        }
        reader.skip(wireType);
    }
    return { statusCode, errorMessage, affectedRows };
}
//# sourceMappingURL=response.js.map