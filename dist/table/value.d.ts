import { DataType } from './data-type.js';
import type { DecimalSpec } from './schema.js';
/** Plain-object stand-in for `greptime.v1.Value`. */
export interface Value {
    readonly valueData: {
        readonly case: string | undefined;
        readonly value?: unknown;
    };
}
export declare function asTimestamp(name: string, v: unknown, dataType: DataType): bigint;
/**
 * Convert a TS value to a proto `Value` message. `null`/`undefined` produces an empty oneof
 * (the protobuf encoding of "null" for row-insert) — callers must reject null-on-non-nullable
 * columns before reaching this layer if the server schema forbids nulls.
 */
export declare function toProtoValue(ts: unknown, dataType: DataType, decimal?: DecimalSpec): Value;
//# sourceMappingURL=value.d.ts.map