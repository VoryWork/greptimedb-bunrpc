// Stage-3 decorators (TS 5+, no experimentalDecorators). Each field decorator receives
// the class field decorator context and registers a column in the per-class metadata
// registry the first time any instance is constructed.
import { Precision as PrecisionValue, precisionToTimestampDataType } from '../table/data-type.js';
import { getOrCreate, registerColumn } from './metadata.js';
/** Attach a table name to the class. */
export function tableName(name) {
    return (target, _ctx) => {
        const m = getOrCreate(target);
        m.tableName = name;
    };
}
/** Mark a class field as a TAG column of the given `DataType`. */
export function tag(dataType, opts = {}) {
    return (_v, ctx) => {
        const fieldName = String(ctx.name);
        const columnName = opts.column ?? fieldName;
        ctx.addInitializer(function () {
            const ctor = this.constructor;
            registerColumn(ctor, { fieldName, columnName, dataType, semantic: 'tag' });
        });
    };
}
/** Mark a class field as a FIELD column of the given `DataType`. */
export function field(dataType, opts = {}) {
    return (_v, ctx) => {
        const fieldName = String(ctx.name);
        const columnName = opts.column ?? fieldName;
        ctx.addInitializer(function () {
            const ctor = this.constructor;
            registerColumn(ctor, { fieldName, columnName, dataType, semantic: 'field' });
        });
    };
}
/** Mark a class field as the TIMESTAMP column. Exactly one per class. */
export function timestamp(opts = {}) {
    const precision = opts.precision ?? PrecisionValue.Millisecond;
    const dataType = precisionToTimestampDataType(precision);
    return (_v, ctx) => {
        const fieldName = String(ctx.name);
        const columnName = opts.column ?? fieldName;
        ctx.addInitializer(function () {
            const ctor = this.constructor;
            registerColumn(ctor, {
                fieldName,
                columnName,
                dataType,
                semantic: 'timestamp',
                precision,
            });
        });
    };
}
export { getMetadata } from './metadata.js';
//# sourceMappingURL=index.js.map