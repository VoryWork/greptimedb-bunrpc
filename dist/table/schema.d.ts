import { DataType, type Precision, type Semantic } from './data-type.js';
export interface ColumnSpec {
    readonly name: string;
    readonly dataType: DataType;
    readonly semantic: Semantic;
    readonly precision?: Precision;
    /** Required for `DataType.Decimal128`; must be `undefined` for every other type. */
    readonly decimal?: DecimalSpec;
}
export interface DecimalSpec {
    /** Total number of significant digits, 1..38. */
    readonly precision: number;
    /** Number of digits to the right of the decimal point, 0..precision. */
    readonly scale: number;
}
/**
 * The table schema definition
 */
export interface TableSchema {
    readonly tableName: string;
    readonly columns: readonly ColumnSpec[];
}
export declare function validateTableSchema(schema: TableSchema): void;
export declare function columnIndex(schema: TableSchema, name: string): number;
//# sourceMappingURL=schema.d.ts.map