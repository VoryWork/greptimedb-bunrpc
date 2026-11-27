import type { EncoderColumn, WasmEncoder } from '../encoder/arena.js';
import type { ColumnSpec } from '../table/schema.js';
import type { Table } from '../table/table.js';
/** Map a table column onto the encoder's descriptor. */
export declare function toEncoderColumn(column: ColumnSpec): EncoderColumn;
/**
 * Encode one table as a `RowInsertRequest` body.
 *
 * Returns a copy: the encoder's buffer is reused by the next table, and the returned bytes are
 * referenced until the whole request is assembled.
 */
export declare function encodeTableInsert(encoder: WasmEncoder, table: Table): Uint8Array;
/**
 * Frame encoded inserts into a `GreptimeRequest`.
 *
 * `headerBytes` is the pre-serialized `RequestHeader` (dbname/auth/timezone), built once per
 * client by `encodeRequestHeader`. Every table becomes one `inserts` entry, matching the
 * upstream semantics where a single unary call carries all tables of the write.
 */
export declare function encodeRequest(headerBytes: Uint8Array, inserts: readonly Uint8Array[]): Uint8Array;
/** Convenience: encode every table into a single request (unary path). */
export declare function encodeTables(encoder: WasmEncoder, headerBytes: Uint8Array, tables: readonly Table[]): Uint8Array;
//# sourceMappingURL=encode.d.ts.map