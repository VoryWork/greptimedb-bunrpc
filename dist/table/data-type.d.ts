/**
 * Numeric values of proto `greptime.v1.ColumnDataType`.
 *
 * These used to come from protobuf codegen. The encoder now talks to the wire format directly
 * (see `src/encoder`), so the only thing the TypeScript side needs is the integer the server
 * expects in `ColumnSchema.datatype` — a table is cheaper to read than a generated module.
 */
export declare const ColumnDataType: {
    readonly BOOLEAN: 0;
    readonly INT8: 1;
    readonly INT16: 2;
    readonly INT32: 3;
    readonly INT64: 4;
    readonly UINT8: 5;
    readonly UINT16: 6;
    readonly UINT32: 7;
    readonly UINT64: 8;
    readonly FLOAT32: 9;
    readonly FLOAT64: 10;
    readonly BINARY: 11;
    readonly STRING: 12;
    readonly DATE: 13;
    readonly DATETIME: 14;
    readonly TIMESTAMP_SECOND: 15;
    readonly TIMESTAMP_MILLISECOND: 16;
    readonly TIMESTAMP_MICROSECOND: 17;
    readonly TIMESTAMP_NANOSECOND: 18;
    readonly TIME_SECOND: 19;
    readonly TIME_MILLISECOND: 20;
    readonly TIME_MICROSECOND: 21;
    readonly TIME_NANOSECOND: 22;
    readonly INTERVAL_YEAR_MONTH: 23;
    readonly INTERVAL_DAY_TIME: 24;
    readonly INTERVAL_MONTH_DAY_NANO: 25;
    readonly DECIMAL128: 30;
    readonly JSON: 31;
};
/** Numeric values of proto `greptime.v1.SemanticType`. */
export declare const SemanticType: {
    readonly TAG: 0;
    readonly FIELD: 1;
    readonly TIMESTAMP: 2;
};
/** A `ColumnDataType` wire value. */
export type ColumnDataTypeCode = (typeof ColumnDataType)[keyof typeof ColumnDataType];
/** A `SemanticType` wire value. */
export type SemanticTypeCode = (typeof SemanticType)[keyof typeof SemanticType];
/** Supported column data types. Mirrors a curated subset of proto ColumnDataType. */
export declare const DataType: {
    readonly Int8: "Int8";
    readonly Int16: "Int16";
    readonly Int32: "Int32";
    readonly Int64: "Int64";
    readonly Uint8: "Uint8";
    readonly Uint16: "Uint16";
    readonly Uint32: "Uint32";
    readonly Uint64: "Uint64";
    readonly Float32: "Float32";
    readonly Float64: "Float64";
    readonly Bool: "Bool";
    readonly String: "String";
    readonly Binary: "Binary";
    readonly Date: "Date";
    /**
     * @deprecated Use `TimestampMicrosecond` instead. GreptimeDB v1.0+ rejects
     * `datetime` at the SQL layer; this type is kept only for interop with tables
     * created on older servers. Semantically an alias of `TimestampMicrosecond`.
     */
    readonly Datetime: "Datetime";
    readonly TimestampSecond: "TimestampSecond";
    readonly TimestampMillisecond: "TimestampMillisecond";
    readonly TimestampMicrosecond: "TimestampMicrosecond";
    readonly TimestampNanosecond: "TimestampNanosecond";
    readonly TimeSecond: "TimeSecond";
    readonly TimeMillisecond: "TimeMillisecond";
    readonly TimeMicrosecond: "TimeMicrosecond";
    readonly TimeNanosecond: "TimeNanosecond";
    readonly Json: "Json";
    /**
     * JSON2 column (GreptimeDB 1.2.1+). FIELD columns only; unary/streaming write paths
     * only. Values are JSON text or JSON-serializable values whose top level is an object;
     * `null` and the JSON text `"null"` both encode as SQL NULL.
     */
    readonly Json2: "Json2";
    /**
     * Fixed-point decimal backed by a 128-bit integer. A column of this type carries
     * `precision`/`scale` metadata (see `ColumnSpec.decimal`) that the encoder ships as a
     * proto `DecimalTypeExtension`. Only supported on the unary/streaming write paths.
     */
    readonly Decimal128: "Decimal128";
};
export type DataType = (typeof DataType)[keyof typeof DataType];
/** Timestamp precision. Only relevant for `addTimestampColumn`. */
export declare const Precision: {
    readonly Second: "Second";
    readonly Millisecond: "Millisecond";
    readonly Microsecond: "Microsecond";
    readonly Nanosecond: "Nanosecond";
};
export type Precision = (typeof Precision)[keyof typeof Precision];
export declare function precisionToTimestampDataType(p: Precision): DataType;
export declare function isTimestampDataType(t: DataType): boolean;
/** Semantic type of a column within a GreptimeDB table. */
export type Semantic = 'tag' | 'field' | 'timestamp';
export declare function toProtoSemanticType(s: Semantic): SemanticTypeCode;
export declare function toProtoDataType(t: DataType): ColumnDataTypeCode;
/**
 * Wire kinds understood by the wasm encoder.
 *
 * These are *how* a value is written, not *what* it means: the encoder needs to know whether a
 * cell comes from the float array, the 64-bit array or the string buffer, and whether it is
 * written as a varint, a fixed-width number or a nested message. The protobuf field number
 * (`toValueField`) carries the semantic part.
 */
export declare const WireKind: {
    /** varint from the float array; negatives become 10-byte two's-complement varints */
    readonly NumberVarint: 0;
    /** varint from the 64-bit array (i64/u64 keep full precision) */
    readonly BigIntVarint: 1;
    readonly Fixed64: 2;
    readonly Fixed32: 3;
    readonly Bool: 4;
    readonly String: 5;
    /** `Decimal128{hi,lo}` nested message, two slots per cell in the 64-bit array */
    readonly Decimal128: 6;
    readonly Bytes: 7;
};
export type WireKindCode = (typeof WireKind)[keyof typeof WireKind];
/**
 * `Value` oneof field number for a column type.
 *
 * Mirrors `greptime.v1.Value` (i8=1 … time_nanosecond=23, decimal128=31). The server keys the
 * decoded scalar type off this field number, so it must match exactly.
 */
export declare function toValueField(t: DataType): number;
/** Wire kind for a column type — see {@link WireKind}. */
export declare function toWireKind(t: DataType): WireKindCode;
//# sourceMappingURL=data-type.d.ts.map