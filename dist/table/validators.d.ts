/**
 * Coerce a JS `number` to a safe `bigint`. Rejects NaN, infinity, non-integers,
 * and values outside the IEEE-754 safe-integer range (where adjacent integers
 * become indistinguishable). The range check is stricter than "i64 fits" because
 * a non-safe `number` can't reliably be round-tripped as an integer.
 */
export declare function numberToSafeBigInt(v: number, name: string): bigint;
/** Validate a `number | bigint` fits in a small-int range. Returns a `number`. */
export declare function asIntInRange(name: string, v: unknown, min: number, max: number): number;
/** Validate a `number | bigint` fits in a 64-bit range. Returns a `bigint`. */
export declare function asBigInt(name: string, v: unknown, min: bigint, max: bigint): bigint;
/** Validate a numeric column input. Allows both `number` and `bigint`. Returns a `number`. */
export declare function asNumber(name: string, v: unknown): number;
export declare function asBoolean(name: string, v: unknown): boolean;
export declare function asString(name: string, v: unknown): string;
export declare function asBinary(v: unknown): Uint8Array;
/**
 * JSON-stringify a value, wrapping the native `TypeError` (bigint/circular) as
 * `ValueError` so the SDK error taxonomy is honored. Also rejects values that
 * `JSON.stringify` returns `undefined` for — functions, symbols, and raw
 * `undefined` — because silently treating those as "no output" sends garbage
 * downstream: the unary path would set `stringValue = undefined` on the proto,
 * and the bulk path's `TextEncoder.encode(undefined)` would write the literal
 * ASCII bytes `"undefined"` into the JSON column. Fail loudly instead.
 */
export declare function safeStringifyJson(v: unknown, name?: string): string;
/** Common 64-bit range constants. */
export declare const I64_MIN: bigint;
export declare const I64_MAX: bigint;
export declare const U64_MIN = 0n;
export declare const U64_MAX: bigint;
/** Decimal128 precision/scale rule: integers with `1<=precision<=38` and `0<=scale<=precision`. */
export declare function isValidDecimalParams(precision: number, scale: number): boolean;
/**
 * Convert a decimal value to the unscaled 128-bit integer that GreptimeDB stores for a
 * `DECIMAL(precision, scale)` column (i.e. `round(value * 10^scale)`). Strings are parsed
 * exactly; numbers are stringified via `String(value)` then {@link expandExponent} (a `number`
 * may already have lost precision before reaching us). Excess fractional digits are rounded
 * half-up on the magnitude (away from zero for negatives, matching Java `BigDecimal.HALF_UP`).
 */
export declare function decimalToUnscaled(value: string | number | bigint, precision: number, scale: number): bigint;
/**
 * Split a signed unscaled integer into the proto `Decimal128 { hi, lo }` pair. `hi`/`lo`
 * are the high/low 64 bits of the two's-complement 128-bit representation, each carried as a
 * signed int64 on the wire (the server reinterprets `lo` as unsigned when reconstructing).
 */
export declare function decimal128Parts(unscaled: bigint): {
    hi: bigint;
    lo: bigint;
};
/**
 * Return `Date.getTime()` as a finite number or throw `ValueError`. A `Date`
 * constructed from bad input (e.g. `new Date('not a date')`) has `.getTime()`
 * === NaN, which silently pollutes downstream arithmetic: `BigInt(NaN)` throws
 * a raw `RangeError`, `Math.floor(NaN / x)` yields NaN, and the Arrow typed
 * array then stores 0 or NaN. Checking once here keeps unary and bulk in sync.
 */
export declare function dateToMs(d: Date, name: string): number;
//# sourceMappingURL=validators.d.ts.map