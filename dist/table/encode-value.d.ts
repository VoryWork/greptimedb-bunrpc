import type { WasmEncoder } from '../encoder/arena.js';
import type { ColumnSpec } from './schema.js';
/**
 * Validate `value` for `spec` and write it into `arena` at `cell`.
 *
 * `cell` is the row-major cell index (`row * columns.length + columnIndex`). `null` and
 * `undefined` become a proto-null (empty `Value` message), which is what the server reads as
 * SQL NULL for a nullable column.
 */
export declare function writeValueInto(arena: WasmEncoder, cell: number, spec: ColumnSpec, value: unknown): void;
//# sourceMappingURL=encode-value.d.ts.map