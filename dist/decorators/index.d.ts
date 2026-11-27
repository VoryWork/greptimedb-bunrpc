import type { DataType, Precision } from '../table/data-type.js';
type FieldDecorator = (value: undefined, context: ClassFieldDecoratorContext) => void;
export interface ColumnOptions {
    /** Override the DB column name. Defaults to the JS field name. */
    readonly column?: string;
}
export interface TimestampOptions extends ColumnOptions {
    /** Override the timestamp precision. Default: Millisecond. */
    readonly precision?: Precision;
}
/** Attach a table name to the class. */
export declare function tableName<TClass extends abstract new (...args: never[]) => unknown>(name: string): (target: TClass, context: ClassDecoratorContext<TClass>) => void;
/** Mark a class field as a TAG column of the given `DataType`. */
export declare function tag(dataType: DataType, opts?: ColumnOptions): FieldDecorator;
/** Mark a class field as a FIELD column of the given `DataType`. */
export declare function field(dataType: DataType, opts?: ColumnOptions): FieldDecorator;
/** Mark a class field as the TIMESTAMP column. Exactly one per class. */
export declare function timestamp(opts?: TimestampOptions): FieldDecorator;
export { getMetadata, type ClassMetadata, type ColumnMetadata } from './metadata.js';
//# sourceMappingURL=index.d.ts.map