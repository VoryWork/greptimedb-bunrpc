// Public DataType / Precision enums. Keep these ergonomic on the user-facing surface;
// the proto `ColumnDataType` values are an implementation detail.
/**
 * Numeric values of proto `greptime.v1.ColumnDataType`.
 *
 * These used to come from protobuf codegen. The encoder now talks to the wire format directly
 * (see `src/encoder`), so the only thing the TypeScript side needs is the integer the server
 * expects in `ColumnSchema.datatype` — a table is cheaper to read than a generated module.
 */
export const ColumnDataType = {
    BOOLEAN: 0,
    INT8: 1,
    INT16: 2,
    INT32: 3,
    INT64: 4,
    UINT8: 5,
    UINT16: 6,
    UINT32: 7,
    UINT64: 8,
    FLOAT32: 9,
    FLOAT64: 10,
    BINARY: 11,
    STRING: 12,
    DATE: 13,
    DATETIME: 14,
    TIMESTAMP_SECOND: 15,
    TIMESTAMP_MILLISECOND: 16,
    TIMESTAMP_MICROSECOND: 17,
    TIMESTAMP_NANOSECOND: 18,
    TIME_SECOND: 19,
    TIME_MILLISECOND: 20,
    TIME_MICROSECOND: 21,
    TIME_NANOSECOND: 22,
    INTERVAL_YEAR_MONTH: 23,
    INTERVAL_DAY_TIME: 24,
    INTERVAL_MONTH_DAY_NANO: 25,
    DECIMAL128: 30,
    JSON: 31,
};
/** Numeric values of proto `greptime.v1.SemanticType`. */
export const SemanticType = {
    TAG: 0,
    FIELD: 1,
    TIMESTAMP: 2,
};
/** Supported column data types. Mirrors a curated subset of proto ColumnDataType. */
export const DataType = {
    Int8: 'Int8',
    Int16: 'Int16',
    Int32: 'Int32',
    Int64: 'Int64',
    Uint8: 'Uint8',
    Uint16: 'Uint16',
    Uint32: 'Uint32',
    Uint64: 'Uint64',
    Float32: 'Float32',
    Float64: 'Float64',
    Bool: 'Bool',
    String: 'String',
    Binary: 'Binary',
    Date: 'Date',
    /**
     * @deprecated Use `TimestampMicrosecond` instead. GreptimeDB v1.0+ rejects
     * `datetime` at the SQL layer; this type is kept only for interop with tables
     * created on older servers. Semantically an alias of `TimestampMicrosecond`.
     */
    Datetime: 'Datetime',
    TimestampSecond: 'TimestampSecond',
    TimestampMillisecond: 'TimestampMillisecond',
    TimestampMicrosecond: 'TimestampMicrosecond',
    TimestampNanosecond: 'TimestampNanosecond',
    TimeSecond: 'TimeSecond',
    TimeMillisecond: 'TimeMillisecond',
    TimeMicrosecond: 'TimeMicrosecond',
    TimeNanosecond: 'TimeNanosecond',
    Json: 'Json',
    /**
     * JSON2 column (GreptimeDB 1.2.1+). FIELD columns only; unary/streaming write paths
     * only. Values are JSON text or JSON-serializable values whose top level is an object;
     * `null` and the JSON text `"null"` both encode as SQL NULL.
     */
    Json2: 'Json2',
    /**
     * Fixed-point decimal backed by a 128-bit integer. A column of this type carries
     * `precision`/`scale` metadata (see `ColumnSpec.decimal`) that the encoder ships as a
     * proto `DecimalTypeExtension`. Only supported on the unary/streaming write paths.
     */
    Decimal128: 'Decimal128',
};
/** Timestamp precision. Only relevant for `addTimestampColumn`. */
export const Precision = {
    Second: 'Second',
    Millisecond: 'Millisecond',
    Microsecond: 'Microsecond',
    Nanosecond: 'Nanosecond',
};
export function precisionToTimestampDataType(p) {
    switch (p) {
        case 'Second':
            return DataType.TimestampSecond;
        case 'Millisecond':
            return DataType.TimestampMillisecond;
        case 'Microsecond':
            return DataType.TimestampMicrosecond;
        case 'Nanosecond':
            return DataType.TimestampNanosecond;
    }
}
export function isTimestampDataType(t) {
    return (t === DataType.TimestampSecond ||
        t === DataType.TimestampMillisecond ||
        t === DataType.TimestampMicrosecond ||
        t === DataType.TimestampNanosecond);
}
export function toProtoSemanticType(s) {
    switch (s) {
        case 'tag':
            return SemanticType.TAG;
        case 'field':
            return SemanticType.FIELD;
        case 'timestamp':
            return SemanticType.TIMESTAMP;
    }
}
export function toProtoDataType(t) {
    switch (t) {
        case DataType.Int8:
            return ColumnDataType.INT8;
        case DataType.Int16:
            return ColumnDataType.INT16;
        case DataType.Int32:
            return ColumnDataType.INT32;
        case DataType.Int64:
            return ColumnDataType.INT64;
        case DataType.Uint8:
            return ColumnDataType.UINT8;
        case DataType.Uint16:
            return ColumnDataType.UINT16;
        case DataType.Uint32:
            return ColumnDataType.UINT32;
        case DataType.Uint64:
            return ColumnDataType.UINT64;
        case DataType.Float32:
            return ColumnDataType.FLOAT32;
        case DataType.Float64:
            return ColumnDataType.FLOAT64;
        case DataType.Bool:
            return ColumnDataType.BOOLEAN;
        case DataType.String:
            return ColumnDataType.STRING;
        case DataType.Binary:
            return ColumnDataType.BINARY;
        case DataType.Date:
            return ColumnDataType.DATE;
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- switch must still map the legacy enum
        case DataType.Datetime:
            return ColumnDataType.DATETIME;
        case DataType.TimestampSecond:
            return ColumnDataType.TIMESTAMP_SECOND;
        case DataType.TimestampMillisecond:
            return ColumnDataType.TIMESTAMP_MILLISECOND;
        case DataType.TimestampMicrosecond:
            return ColumnDataType.TIMESTAMP_MICROSECOND;
        case DataType.TimestampNanosecond:
            return ColumnDataType.TIMESTAMP_NANOSECOND;
        case DataType.TimeSecond:
            return ColumnDataType.TIME_SECOND;
        case DataType.TimeMillisecond:
            return ColumnDataType.TIME_MILLISECOND;
        case DataType.TimeMicrosecond:
            return ColumnDataType.TIME_MICROSECOND;
        case DataType.TimeNanosecond:
            return ColumnDataType.TIME_NANOSECOND;
        case DataType.Json:
        case DataType.Json2:
            return ColumnDataType.JSON;
        case DataType.Decimal128:
            return ColumnDataType.DECIMAL128;
    }
}
/**
 * Wire kinds understood by the wasm encoder.
 *
 * These are *how* a value is written, not *what* it means: the encoder needs to know whether a
 * cell comes from the float array, the 64-bit array or the string buffer, and whether it is
 * written as a varint, a fixed-width number or a nested message. The protobuf field number
 * (`toValueField`) carries the semantic part.
 */
export const WireKind = {
    /** varint from the float array; negatives become 10-byte two's-complement varints */
    NumberVarint: 0,
    /** varint from the 64-bit array (i64/u64 keep full precision) */
    BigIntVarint: 1,
    Fixed64: 2,
    Fixed32: 3,
    Bool: 4,
    String: 5,
    /** `Decimal128{hi,lo}` nested message, two slots per cell in the 64-bit array */
    Decimal128: 6,
    Bytes: 7,
};
/**
 * `Value` oneof field number for a column type.
 *
 * Mirrors `greptime.v1.Value` (i8=1 … time_nanosecond=23, decimal128=31). The server keys the
 * decoded scalar type off this field number, so it must match exactly.
 */
export function toValueField(t) {
    switch (t) {
        case DataType.Int8:
            return 1;
        case DataType.Int16:
            return 2;
        case DataType.Int32:
            return 3;
        case DataType.Int64:
            return 4;
        case DataType.Uint8:
            return 5;
        case DataType.Uint16:
            return 6;
        case DataType.Uint32:
            return 7;
        case DataType.Uint64:
            return 8;
        case DataType.Float32:
            return 9;
        case DataType.Float64:
            return 10;
        case DataType.Bool:
            return 11;
        case DataType.Binary:
            return 12;
        case DataType.String:
            return 13;
        case DataType.Date:
            return 14;
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- legacy alias still needs a wire field
        case DataType.Datetime:
            return 15;
        case DataType.TimestampSecond:
            return 16;
        case DataType.TimestampMillisecond:
            return 17;
        case DataType.TimestampMicrosecond:
            return 18;
        case DataType.TimestampNanosecond:
            return 19;
        case DataType.TimeSecond:
            return 20;
        case DataType.TimeMillisecond:
            return 21;
        case DataType.TimeMicrosecond:
            return 22;
        case DataType.TimeNanosecond:
            return 23;
        case DataType.Decimal128:
            return 31;
        case DataType.Json:
            // The unary path ships JSON columns as string_value.
            return 13;
        case DataType.Json2:
            // JSON2 would be json_value = 42; rejected by the encoder.
            return 42;
    }
}
/** Wire kind for a column type — see {@link WireKind}. */
export function toWireKind(t) {
    switch (t) {
        case DataType.Int64:
        case DataType.Uint64:
            return WireKind.BigIntVarint;
        case DataType.Float32:
            return WireKind.Fixed32;
        case DataType.Float64:
            return WireKind.Fixed64;
        case DataType.Bool:
            return WireKind.Bool;
        case DataType.String:
            return WireKind.String;
        case DataType.Binary:
            return WireKind.Bytes;
        case DataType.Decimal128:
            return WireKind.Decimal128;
        case DataType.Json:
            return WireKind.String;
        case DataType.Datetime:
        case DataType.TimestampSecond:
        case DataType.TimestampMillisecond:
        case DataType.TimestampMicrosecond:
        case DataType.TimestampNanosecond:
        case DataType.TimeSecond:
        case DataType.TimeMillisecond:
        case DataType.TimeMicrosecond:
        case DataType.TimeNanosecond:
            // Timestamps, times and datetime are int64 microseconds/units on the wire; routing them
            // through the 64-bit array keeps values beyond 2^53 exact.
            return WireKind.BigIntVarint;
        default:
            // Int8/16/32, Uint8/16/32 and Date (int32 days) are plain varints.
            return WireKind.NumberVarint;
    }
}
//# sourceMappingURL=data-type.js.map