// Request encoding: table rows → one `GreptimeRequest` byte string.
//
// The per-cell work happens inside the wasm encoder (see `src/encoder/arena.ts`); this module
// only maps the public table description onto the encoder's column descriptors and frames the
// encoded inserts into the enclosing messages.
//
// Wire layout produced here (verified against the protobuf descriptors of `@greptime/ingester`
// 0.3.0, and against bytes captured from it):
//
//   GreptimeRequest { header = 1, row_inserts = 6 }
//   RowInsertRequests { inserts = 1 repeated }
//   RowInsertRequest { table_name = 1, rows = 2 }     ← encodeTableInsert produces this body

import type { EncoderColumn, WasmEncoder } from '../encoder/arena.js'
import { ProtoWriter, varintLength } from '../proto/writer.js'
import type { ColumnSpec } from '../table/schema.js'
import { toProtoDataType, toProtoSemanticType, toValueField, toWireKind } from '../table/data-type.js'
import { writeValueInto } from '../table/encode-value.js'
import type { Table } from '../table/table.js'

/** Map a table column onto the encoder's descriptor. */
export function toEncoderColumn(column: ColumnSpec): EncoderColumn {
  return {
    name: column.name,
    datatype: toProtoDataType(column.dataType),
    semantic: toProtoSemanticType(column.semantic),
    valueField: toValueField(column.dataType),
    wire: toWireKind(column.dataType),
    ...(column.decimal !== undefined ? { decimal: column.decimal } : {}),
  }
}

/**
 * Encode one table as a `RowInsertRequest` body.
 *
 * Returns a copy: the encoder's buffer is reused by the next table, and the returned bytes are
 * referenced until the whole request is assembled.
 */
export function encodeTableInsert(encoder: WasmEncoder, table: Table): Uint8Array {
  const schema = table.schema()
  const columns = schema.columns
  const encoderColumns = columns.map(toEncoderColumn)
  const rows = table.rows()

  encoder.begin(rows.length, encoderColumns, schema.tableName)
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex] as readonly unknown[]
    const base = rowIndex * columns.length
    for (let columnIndex = 0; columnIndex < columns.length; columnIndex += 1) {
      writeValueInto(encoder, base + columnIndex, columns[columnIndex] as ColumnSpec, row[columnIndex])
    }
  }
  // `finish()` hands back a view into wasm memory; copy before the arena is reused.
  return encoder.finish().slice()
}

/**
 * Frame encoded inserts into a `GreptimeRequest`.
 *
 * `headerBytes` is the pre-serialized `RequestHeader` (dbname/auth/timezone), built once per
 * client by `encodeRequestHeader`. Every table becomes one `inserts` entry, matching the
 * upstream semantics where a single unary call carries all tables of the write.
 */
export function encodeRequest(headerBytes: Uint8Array, inserts: readonly Uint8Array[]): Uint8Array {
  let insertsPayload = 0
  for (const insert of inserts) insertsPayload += 1 + varintLength(insert.length) + insert.length

  const writer = new ProtoWriter(headerBytes.length + insertsPayload + 32)
  writer.messageField(1, headerBytes)
  writer.tag(6, 2) // GreptimeRequest.row_inserts
  writer.varint(insertsPayload)
  for (const insert of inserts) {
    writer.messageField(1, insert) // RowInsertRequests.inserts
  }
  return writer.finish().slice()
}

/** Convenience: encode every table into a single request (unary path). */
export function encodeTables(encoder: WasmEncoder, headerBytes: Uint8Array, tables: readonly Table[]): Uint8Array {
  return encodeRequest(
    headerBytes,
    tables.map((table) => encodeTableInsert(encoder, table)),
  )
}
