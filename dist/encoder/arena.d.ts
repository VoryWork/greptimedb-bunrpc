import { type WireKindCode } from '../table/data-type.js';
/** A column as the encoder needs to see it: wire mechanics plus server-side type codes. */
export interface EncoderColumn {
    readonly name: string;
    /** proto `ColumnDataType` value written into `ColumnSchema.datatype` */
    readonly datatype: number;
    /** proto `SemanticType` value: 0 tag, 1 field, 2 timestamp */
    readonly semantic: number;
    /** `Value` oneof field number, e.g. 10 for `f64_value` */
    readonly valueField: number;
    /** how the cell bytes are produced */
    readonly wire: WireKindCode;
    /** required for `Decimal128` columns */
    readonly decimal?: {
        readonly precision: number;
        readonly scale: number;
    };
}
/** Raised when a batch does not fit the arena. Always a programming/config error, not I/O. */
export declare class EncoderCapacityError extends Error {
    constructor(message: string);
}
/**
 * Batch arena over one instance of the wasm encoder.
 *
 * One instance is enough: the encoder is synchronous, so no interleaving is possible, and
 * reusing the arena avoids re-allocating megabytes of buffers per batch.
 */
export declare class WasmEncoder {
    private readonly exports;
    /** Current batch shape. */
    private rows;
    private cols;
    /** Allocated capacity, always >= the current batch shape. */
    private capacityRows;
    private capacityCols;
    private tableNameLength;
    private stringCursor;
    private pointers;
    private sizes;
    private view;
    private constructor();
    /** Instantiate the encoder from `encoder.wasm` (or an explicit path). */
    static load(wasmPath?: string | URL): Promise<WasmEncoder>;
    /**
     * Prepare a batch of `rows` × `columns`.
     *
     * Column metadata and the table name are copied into the arena here; cells are written by the
     * caller through {@link setNumber} / {@link setBigInt} / {@link setDecimal} / {@link setString}
     * / {@link setNull}, then {@link finish} produces the encoded bytes.
     */
    begin(rows: number, columns: readonly EncoderColumn[], tableName: string): void;
    /** Write a numeric cell (`NumberVarint`, `Fixed64`, `Fixed32`, `Bool`). */
    setNumber(cell: number, value: number): void;
    /** Write a 64-bit cell (`BigIntVarint`). */
    setBigInt(cell: number, value: bigint): void;
    /** Write a `Decimal128` cell: the unscaled value split into hi/lo halves. */
    setDecimal(cell: number, hi: bigint, lo: bigint): void;
    /** Write a string/binary cell. */
    setString(cell: number, value: string | Uint8Array): void;
    /** Mark a cell as proto-null: the `Value` message is emitted with an empty body. */
    setNull(cell: number): void;
    /**
     * Encode the batch as a `RowInsertRequest` body (table name + rows).
     *
     * The returned view lives in wasm memory and is only valid until the next `begin()`; callers
     * copy it into their request buffer immediately.
     */
    finish(): Uint8Array;
    /** Allocate or grow the arena for a batch of `rows` × `cols`. */
    private ensure;
    private resetViews;
    private release;
}
/**
 * Load the shared encoder instance.
 *
 * Convenience wrapper for callers that do not need an explicit wasm path: the module is loaded
 * once per process and reused by every writer.
 */
export declare function loadEncoder(wasmPath?: string | URL): Promise<WasmEncoder>;
//# sourceMappingURL=arena.d.ts.map