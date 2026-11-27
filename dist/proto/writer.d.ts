/** A protobuf wire type. */
export declare const WireType: {
    readonly Varint: 0;
    readonly Fixed64: 1;
    readonly LengthDelimited: 2;
    readonly Fixed32: 5;
};
/**
 * Growable protobuf writer.
 *
 * Writes little-endian protobuf wire format (varints, length-delimited fields). Not a general
 * implementation: it has no reflection, no unknown-field handling and no string interning —
 * callers pass raw UTF-8 bytes.
 */
export declare class ProtoWriter {
    private buffer;
    private position;
    constructor(capacity?: number);
    /** Reserve room for `extra` more bytes, doubling the buffer as needed. */
    private ensure;
    /** Write a single raw byte. */
    byte(value: number): this;
    /** Write an unsigned varint. */
    varint(value: number): this;
    /** Write a field tag (`fieldNumber` + wire type). */
    tag(fieldNumber: number, wireType: number): this;
    /** Write a length-delimited field from raw bytes. */
    bytesField(fieldNumber: number, bytes: Uint8Array): this;
    /** Write a varint field. */
    varintField(fieldNumber: number, value: number): this;
    /** Write a nested message field; `body` is the already-encoded child message. */
    messageField(fieldNumber: number, body: Uint8Array): this;
    /** Append raw bytes without a tag or length prefix. */
    raw(bytes: Uint8Array): this;
    /** Number of bytes written so far. */
    get length(): number;
    /** Return the written bytes as a view (valid until the next write). */
    finish(): Uint8Array;
}
/** Number of bytes a varint for `value` occupies. */
export declare function varintLength(value: number): number;
//# sourceMappingURL=writer.d.ts.map