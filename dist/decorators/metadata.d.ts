import type { DataType, Precision, Semantic } from '../table/data-type.js';
export interface ColumnMetadata {
    readonly fieldName: string;
    readonly columnName: string;
    readonly dataType: DataType;
    readonly semantic: Semantic;
    readonly precision?: Precision;
}
export interface ClassMetadata {
    tableName?: string;
    readonly columns: ColumnMetadata[];
    readonly _registered: Set<string>;
}
export declare function getOrCreate(ctor: object): ClassMetadata;
export declare function getMetadata(ctor: object): ClassMetadata | undefined;
export declare function registerColumn(ctor: object, column: ColumnMetadata): void;
//# sourceMappingURL=metadata.d.ts.map