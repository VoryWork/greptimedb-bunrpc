import { SchemaError } from '../errors.js';
import { DataType, Precision, isTimestampDataType, precisionToTimestampDataType, } from './data-type.js';
import { validateTableSchema } from './schema.js';
import { isValidDecimalParams } from './validators.js';
/**
 * Table builder — accumulates column definitions and rows, then hands off to the writer.
 *
 * Schema is mutable only until the first row is added; after that, further column mutations
 * throw `SchemaError`. This matches Rust's frozen-after-first-row behavior and prevents
 * accidental schema drift between batches.
 */
export class Table {
    _tableName;
    _columns = [];
    _rows = [];
    _frozen = false;
    // Cached column-name lookup set; populated by freezeSchema(). Avoids rebuilding
    // a Set on every addRowObject() call once the schema is immutable.
    _columnNameSet;
    constructor(tableName) {
        if (tableName.length === 0)
            throw new SchemaError('table name must not be empty');
        this._tableName = tableName;
    }
    static new(tableName) {
        return new Table(tableName);
    }
    /** Add a TAG column (part of the row's primary key). */
    addTagColumn(name, dataType) {
        return this.addColumn({ name, dataType, semantic: 'tag' });
    }
    /** Add a FIELD column (non-indexed value). */
    addFieldColumn(name, dataType) {
        return this.addColumn({ name, dataType, semantic: 'field' });
    }
    /**
     * Add a `DECIMAL(precision, scale)` FIELD column. Values are passed as decimal strings
     * (recommended for exactness), numbers, or bigints; the encoder ships them as a 128-bit
     * unscaled integer. Only supported on the unary/streaming write paths.
     */
    addDecimalFieldColumn(name, precision, scale) {
        if (!isValidDecimalParams(precision, scale)) {
            throw new SchemaError(`Decimal128 column "${name}" has invalid precision/scale (precision=${precision}, ` +
                `scale=${scale}); require 1<=precision<=38 and 0<=scale<=precision`);
        }
        return this.addColumn({
            name,
            dataType: DataType.Decimal128,
            semantic: 'field',
            decimal: { precision, scale },
        });
    }
    /**
     * Add the TIMESTAMP column. Exactly one per table is required. Default precision is
     * millisecond, matching Go's `types.TIMESTAMP_MILLISECOND` default.
     */
    addTimestampColumn(name, precision = Precision.Millisecond) {
        const dataType = precisionToTimestampDataType(precision);
        return this.addColumn({ name, dataType, semantic: 'timestamp', precision });
    }
    addColumn(spec) {
        if (this._frozen) {
            throw new SchemaError(`cannot add column "${spec.name}" to "${this._tableName}" after rows have been added`);
        }
        if (spec.semantic === 'timestamp' && !isTimestampDataType(spec.dataType)) {
            throw new SchemaError(`timestamp column "${spec.name}" requires a Timestamp* dataType, got ${spec.dataType}`);
        }
        if (spec.dataType === DataType.Json2 && spec.semantic !== 'field') {
            throw new SchemaError(`Json2 column "${spec.name}" must be a FIELD column`);
        }
        if (spec.dataType === DataType.Decimal128 && spec.decimal === undefined) {
            throw new SchemaError(`Decimal128 column "${spec.name}" requires precision/scale; use addDecimalFieldColumn()`);
        }
        if (spec.decimal !== undefined && spec.dataType !== DataType.Decimal128) {
            throw new SchemaError(`column "${spec.name}" carries decimal metadata but is not a Decimal128 column`);
        }
        if (this._columns.some((c) => c.name === spec.name)) {
            throw new SchemaError(`column "${spec.name}" already exists on table "${this._tableName}"`);
        }
        this._columns.push(spec);
        return this;
    }
    /**
     * Append a row by positional values. `values.length` must equal `columns.length`.
     * `null` / `undefined` encode as proto-null.
     */
    addRow(values) {
        this.freezeSchema();
        if (values.length !== this._columns.length) {
            throw new SchemaError(`row length ${values.length} does not match column count ${this._columns.length}`);
        }
        this._rows.push([...values]);
        return this;
    }
    /**
     * Append a row by column name. Missing keys become null. Extra keys throw `SchemaError`.
     */
    addRowObject(row) {
        this.freezeSchema();
        const out = new Array(this._columns.length).fill(null);
        const knownNames = this._columnNameSet;
        if (knownNames === undefined) {
            throw new SchemaError('internal error: frozen schema missing column-name cache');
        }
        for (const key of Object.keys(row)) {
            if (!knownNames.has(key)) {
                throw new SchemaError(`unknown column "${key}" for table "${this._tableName}"`);
            }
        }
        for (let i = 0; i < this._columns.length; i++) {
            const colSpec = this._columns[i];
            if (colSpec === undefined)
                continue;
            const v = row[colSpec.name];
            out[i] = v ?? null;
        }
        this._rows.push(out);
        return this;
    }
    schema() {
        const schema = {
            tableName: this._tableName,
            columns: [...this._columns],
        };
        validateTableSchema(schema);
        return schema;
    }
    rowCount() {
        return this._rows.length;
    }
    columnCount() {
        return this._columns.length;
    }
    tableName() {
        return this._tableName;
    }
    /** Read-only view of accumulated rows, for the writer to consume. */
    rows() {
        return this._rows;
    }
    columns() {
        return this._columns;
    }
    freezeSchema() {
        if (this._frozen)
            return;
        const schema = { tableName: this._tableName, columns: [...this._columns] };
        validateTableSchema(schema);
        this._columnNameSet = new Set(this._columns.map((c) => c.name));
        this._frozen = true;
    }
}
//# sourceMappingURL=table.js.map