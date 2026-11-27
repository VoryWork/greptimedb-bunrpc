import { DataType, Precision } from './data-type.js';
import { type ColumnSpec, type TableSchema } from './schema.js';
/**
 * Table builder — accumulates column definitions and rows, then hands off to the writer.
 *
 * Schema is mutable only until the first row is added; after that, further column mutations
 * throw `SchemaError`. This matches Rust's frozen-after-first-row behavior and prevents
 * accidental schema drift between batches.
 */
export declare class Table {
    private readonly _tableName;
    private readonly _columns;
    private readonly _rows;
    private _frozen;
    private _columnNameSet;
    private constructor();
    static new(tableName: string): Table;
    /** Add a TAG column (part of the row's primary key). */
    addTagColumn(name: string, dataType: DataType): this;
    /** Add a FIELD column (non-indexed value). */
    addFieldColumn(name: string, dataType: DataType): this;
    /**
     * Add a `DECIMAL(precision, scale)` FIELD column. Values are passed as decimal strings
     * (recommended for exactness), numbers, or bigints; the encoder ships them as a 128-bit
     * unscaled integer. Only supported on the unary/streaming write paths.
     */
    addDecimalFieldColumn(name: string, precision: number, scale: number): this;
    /**
     * Add the TIMESTAMP column. Exactly one per table is required. Default precision is
     * millisecond, matching Go's `types.TIMESTAMP_MILLISECOND` default.
     */
    addTimestampColumn(name: string, precision?: Precision): this;
    private addColumn;
    /**
     * Append a row by positional values. `values.length` must equal `columns.length`.
     * `null` / `undefined` encode as proto-null.
     */
    addRow(values: readonly unknown[]): this;
    /**
     * Append a row by column name. Missing keys become null. Extra keys throw `SchemaError`.
     */
    addRowObject(row: Readonly<Record<string, unknown>>): this;
    schema(): TableSchema;
    rowCount(): number;
    columnCount(): number;
    tableName(): string;
    /** Read-only view of accumulated rows, for the writer to consume. */
    rows(): readonly (readonly unknown[])[];
    columns(): readonly ColumnSpec[];
    private freezeSchema;
}
//# sourceMappingURL=table.d.ts.map