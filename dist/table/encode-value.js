// Hot path: validate one cell and write it straight into the wasm arena.
//
// `toProtoValue` in `value.ts` is the public, allocation-friendly representation (and what the
// upstream API exposes); it builds a `Value` message object per cell. The write path cannot
// afford that — a 5,000 x 22 batch would allocate 110k objects — so this module performs the
// same validation and writes the primitive into the arena instead.
//
// Both paths call the same validators (`asIntInRange`, `asBigInt`, `decimalToUnscaled`, …), so
// range checks and error messages cannot drift apart. The wire-level mapping (field number,
// varint vs fixed, decimal hi/lo) is decided once in `data-type.ts` and in `wasm/src/lib.rs`.
import { ValueError } from '../errors.js';
import { DataType } from './data-type.js';
import { I64_MAX, I64_MIN, U64_MAX, asBigInt, asBinary, asBoolean, asIntInRange, asNumber, asString, dateToMs, decimal128Parts, decimalToUnscaled, safeStringifyJson, } from './validators.js';
import { asTimestamp } from './value.js';
const I8_MIN = -(2 ** 7);
const I8_MAX = 2 ** 7 - 1;
const I16_MIN = -(2 ** 15);
const I16_MAX = 2 ** 15 - 1;
const I32_MIN = -(2 ** 31);
const I32_MAX = 2 ** 31 - 1;
const U8_MAX = 2 ** 8 - 1;
const U16_MAX = 2 ** 16 - 1;
const U32_MAX = 2 ** 32 - 1;
/** Days since the Unix epoch for a `Date`, matching the `date` column wire semantics. */
function dateToUnixDays(value) {
    return Math.floor(dateToMs(value, 'Date') / 86_400_000);
}
/**
 * Validate `value` for `spec` and write it into `arena` at `cell`.
 *
 * `cell` is the row-major cell index (`row * columns.length + columnIndex`). `null` and
 * `undefined` become a proto-null (empty `Value` message), which is what the server reads as
 * SQL NULL for a nullable column.
 */
export function writeValueInto(arena, cell, spec, value) {
    if (value === null || value === undefined) {
        arena.setNull(cell);
        return;
    }
    switch (spec.dataType) {
        case DataType.Int8:
            arena.setNumber(cell, asIntInRange('Int8', value, I8_MIN, I8_MAX));
            return;
        case DataType.Int16:
            arena.setNumber(cell, asIntInRange('Int16', value, I16_MIN, I16_MAX));
            return;
        case DataType.Int32:
            arena.setNumber(cell, asIntInRange('Int32', value, I32_MIN, I32_MAX));
            return;
        case DataType.Uint8:
            arena.setNumber(cell, asIntInRange('Uint8', value, 0, U8_MAX));
            return;
        case DataType.Uint16:
            arena.setNumber(cell, asIntInRange('Uint16', value, 0, U16_MAX));
            return;
        case DataType.Uint32:
            arena.setNumber(cell, asIntInRange('Uint32', value, 0, U32_MAX));
            return;
        case DataType.Int64:
            arena.setBigInt(cell, asBigInt('Int64', value, I64_MIN, I64_MAX));
            return;
        case DataType.Uint64:
            arena.setBigInt(cell, asBigInt('Uint64', value, 0n, U64_MAX));
            return;
        case DataType.Float32:
            arena.setNumber(cell, asNumber('Float32', value));
            return;
        case DataType.Float64:
            arena.setNumber(cell, asNumber('Float64', value));
            return;
        case DataType.Bool:
            arena.setNumber(cell, asBoolean('Bool', value) ? 1 : 0);
            return;
        case DataType.String:
            arena.setString(cell, asString('String', value));
            return;
        case DataType.Binary:
            arena.setString(cell, asBinary(value));
            return;
        case DataType.Date:
            arena.setNumber(cell, value instanceof Date ? dateToUnixDays(value) : asIntInRange('Date', value, I32_MIN, I32_MAX));
            return;
        case DataType.Datetime:
        case DataType.TimestampSecond:
        case DataType.TimestampMillisecond:
        case DataType.TimestampMicrosecond:
        case DataType.TimestampNanosecond:
            arena.setBigInt(cell, asTimestamp('Timestamp', value, spec.dataType));
            return;
        case DataType.TimeSecond:
            arena.setBigInt(cell, asBigInt('TimeSecond', value, I64_MIN, I64_MAX));
            return;
        case DataType.TimeMillisecond:
            arena.setBigInt(cell, asBigInt('TimeMillisecond', value, I64_MIN, I64_MAX));
            return;
        case DataType.TimeMicrosecond:
            arena.setBigInt(cell, asBigInt('TimeMicrosecond', value, I64_MIN, I64_MAX));
            return;
        case DataType.TimeNanosecond:
            arena.setBigInt(cell, asBigInt('TimeNanosecond', value, I64_MIN, I64_MAX));
            return;
        case DataType.Decimal128: {
            if (spec.decimal === undefined) {
                throw new ValueError('Decimal128 column is missing precision/scale metadata');
            }
            const unscaled = decimalToUnscaled(value, spec.decimal.precision, spec.decimal.scale);
            const { hi, lo } = decimal128Parts(unscaled);
            arena.setDecimal(cell, hi, lo);
            return;
        }
        case DataType.Json:
            // The unary row-insert path ships JSON columns as `string_value` holding the JSON text
            // (pre-serialized strings are taken verbatim), which is exactly the string wire kind.
            arena.setString(cell, safeStringifyJson(value));
            return;
        case DataType.Json2:
            // JSON2 embeds a nested `JsonValue` message per cell; the encoder does not implement that
            // variant (see README "Scope"). Fail loudly instead of writing a value the server would
            // misinterpret as another type.
            throw new ValueError('Json2 columns are not supported by the wasm encoder');
        default: {
            const exhaustive = spec.dataType;
            throw new ValueError(`unhandled column data type ${String(exhaustive)}`);
        }
    }
}
//# sourceMappingURL=encode-value.js.map