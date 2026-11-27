import { Table } from '../table/table.js';
/**
 * Turn a list of decorator-annotated instances into one `Table` per distinct class.
 * Rows are grouped by class; instances of the same class share a Table.
 */
export declare function objectsToTables(instances: readonly object[]): Table[];
//# sourceMappingURL=object-mapper.d.ts.map