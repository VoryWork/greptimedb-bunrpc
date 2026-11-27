// WebAssembly encoder host: module loading plus the batch arena the TypeScript encoder fills.
//
// Memory ownership: the module's linear memory is the only place batch data lives. The arena
// allocates every region once up front and only grows by re-allocating the whole layout,
// because growing wasm memory detaches any typed-array view created before the growth. Views
// are therefore (re)built only after all allocations for the new capacity have happened.

import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { WireKind, type WireKindCode } from '../table/data-type.js'

/** Exports of `wasm/src/lib.rs` that the arena uses. */
interface EncoderExports {
  memory: WebAssembly.Memory
  gtdb_alloc: (length: number) => number
  gtdb_free: (pointer: number, length: number) => void
  gtdb_encode_insert: (
    outPointer: number,
    outCapacity: number,
    tablePointer: number,
    tableLength: number,
    rows: number,
    cols: number,
    tags: number,
    wires: number,
    dtypes: number,
    sems: number,
    decimalPrecision: number,
    decimalScale: number,
    nameOffsets: number,
    nameLengths: number,
    names: number,
    numbers: number,
    bigints: number,
    stringOffsets: number,
    stringLengths: number,
    strings: number,
    nulls: number,
  ) => number
}

/** A column as the encoder needs to see it: wire mechanics plus server-side type codes. */
export interface EncoderColumn {
  readonly name: string
  /** proto `ColumnDataType` value written into `ColumnSchema.datatype` */
  readonly datatype: number
  /** proto `SemanticType` value: 0 tag, 1 field, 2 timestamp */
  readonly semantic: number
  /** `Value` oneof field number, e.g. 10 for `f64_value` */
  readonly valueField: number
  /** how the cell bytes are produced */
  readonly wire: WireKindCode
  /** required for `Decimal128` columns */
  readonly decimal?: { readonly precision: number; readonly scale: number }
}

/** Raised when a batch does not fit the arena. Always a programming/config error, not I/O. */
export class EncoderCapacityError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EncoderCapacityError'
  }
}

/** Default output buffer per batch: ~240 B/row for a 22-column row leaves room for ~30k rows. */
const DEFAULT_OUTPUT_BYTES = 8 * 1024 * 1024
/** Fixed column-metadata region: 64 columns is far beyond any model in this system. */
const MAX_COLUMNS = 64
const NAME_BYTES = 4096
const TABLE_NAME_BYTES = 256
const MIN_STRING_BYTES = 256 * 1024
const MAX_STRING_BYTES = 16 * 1024 * 1024

const utf8 = new TextEncoder()

/** Candidate locations for `encoder.wasm`, in resolution order (dist build, then source tree). */
function wasmCandidates(): string[] {
  const here = dirname(fileURLToPath(import.meta.url))
  return [
    resolve(here, '../encoder.wasm'),
    resolve(here, '../../wasm/encoder.wasm'),
    resolve(here, '../../../wasm/encoder.wasm'),
  ]
}

function findWasmPath(): string {
  const candidates = wasmCandidates()
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate
  }
  throw new Error(
    `gtdb-rpc: encoder.wasm not found. Looked in:\n${candidates.join('\n')}\nRun \`bun run build:wasm\` (or check that dist/encoder.wasm shipped).`,
  )
}

const moduleCache = new Map<string, Promise<WasmEncoder>>()

/**
 * Batch arena over one instance of the wasm encoder.
 *
 * One instance is enough: the encoder is synchronous, so no interleaving is possible, and
 * reusing the arena avoids re-allocating megabytes of buffers per batch.
 */
export class WasmEncoder {
  private readonly exports: EncoderExports

  /** Current batch shape. */
  private rows = 0
  private cols = 0
  /** Allocated capacity, always >= the current batch shape. */
  private capacityRows = 0
  private capacityCols = 0
  private tableNameLength = 0
  private stringCursor = 0

  private pointers = emptyPointers()
  private sizes = emptyPointers()

  private view = {
    numbers: new Float64Array(0),
    bigints: new BigInt64Array(0),
    strings: new Uint8Array(0),
    stringOffsets: new Uint32Array(0),
    stringLengths: new Uint32Array(0),
    nulls: new Uint8Array(0),
  }

  private constructor(exports: EncoderExports) {
    this.exports = exports
  }

  /** Instantiate the encoder from `encoder.wasm` (or an explicit path). */
  static async load(wasmPath?: string | URL): Promise<WasmEncoder> {
    const path = wasmPath === undefined ? undefined : String(wasmPath)
    const key = path ?? 'default'
    const cached = moduleCache.get(key)
    if (cached !== undefined) return cached

    const promise = (async () => {
      const source = path ?? findWasmPath()
      const bytes = readFileSync(source)
      const { instance } = await WebAssembly.instantiate(bytes, {})
      const exports = instance.exports as unknown as EncoderExports
      if (typeof exports.gtdb_encode_insert !== 'function') {
        throw new Error(`gtdb-rpc: wasm encoder at ${source} is missing gtdb_encode_insert`)
      }
      return new WasmEncoder(exports)
    })()
    moduleCache.set(key, promise)
    return promise
  }

  /**
   * Prepare a batch of `rows` × `columns`.
   *
   * Column metadata and the table name are copied into the arena here; cells are written by the
   * caller through {@link setNumber} / {@link setBigInt} / {@link setDecimal} / {@link setString}
   * / {@link setNull}, then {@link finish} produces the encoded bytes.
   */
  begin(rows: number, columns: readonly EncoderColumn[], tableName: string): void {
    if (columns.length === 0) throw new EncoderCapacityError('a batch needs at least one column')
    if (columns.length > MAX_COLUMNS) {
      throw new EncoderCapacityError(`batch has ${columns.length} columns, the encoder supports at most ${MAX_COLUMNS}`)
    }
    this.ensure(rows, columns.length)
    this.rows = rows
    this.cols = columns.length
    this.stringCursor = 0

    const buffer = this.exports.memory.buffer
    const tags = new Uint32Array(buffer, this.pointers.tags, columns.length)
    const wires = new Uint8Array(buffer, this.pointers.wires, columns.length)
    const dtypes = new Uint8Array(buffer, this.pointers.dtypes, columns.length)
    const sems = new Uint8Array(buffer, this.pointers.sems, columns.length)
    const precisions = new Uint8Array(buffer, this.pointers.decimalPrecision, columns.length)
    const scales = new Uint8Array(buffer, this.pointers.decimalScale, columns.length)
    const nameOffsets = new Uint32Array(buffer, this.pointers.nameOffsets, columns.length)
    const nameLengths = new Uint32Array(buffer, this.pointers.nameLengths, columns.length)
    const names = new Uint8Array(buffer, this.pointers.names, this.sizes.names)

    let nameCursor = 0
    for (let index = 0; index < columns.length; index += 1) {
      const column = columns[index] as EncoderColumn
      const encoded = utf8.encode(column.name)
      if (nameCursor + encoded.length > names.length) {
        throw new EncoderCapacityError(`column names exceed ${NAME_BYTES} bytes in one batch`)
      }
      names.set(encoded, nameCursor)
      tags[index] = column.valueField
      wires[index] = column.wire
      dtypes[index] = column.datatype
      sems[index] = column.semantic
      precisions[index] = column.decimal?.precision ?? 0
      scales[index] = column.decimal?.scale ?? 0
      nameOffsets[index] = nameCursor
      nameLengths[index] = encoded.length
      nameCursor += encoded.length
    }

    const tableBytes = utf8.encode(tableName)
    if (tableBytes.length > TABLE_NAME_BYTES) {
      throw new EncoderCapacityError(`table name "${tableName}" exceeds ${TABLE_NAME_BYTES} bytes`)
    }
    new Uint8Array(buffer, this.pointers.tableName, tableBytes.length).set(tableBytes)
    this.tableNameLength = tableBytes.length

    this.view.nulls.fill(0, 0, rows * columns.length)
  }

  /** Write a numeric cell (`NumberVarint`, `Fixed64`, `Fixed32`, `Bool`). */
  setNumber(cell: number, value: number): void {
    this.view.numbers[cell] = value
  }

  /** Write a 64-bit cell (`BigIntVarint`). */
  setBigInt(cell: number, value: bigint): void {
    // Every cell owns two 64-bit slots: one for the value (i64/u64), or the hi/lo halves of a
    // Decimal128. Sharing a single slot per cell would let a later timestamp overwrite an
    // earlier decimal half — the two encodings must agree on the layout.
    this.view.bigints[cell * 2] = value
  }

  /** Write a `Decimal128` cell: the unscaled value split into hi/lo halves. */
  setDecimal(cell: number, hi: bigint, lo: bigint): void {
    this.view.bigints[cell * 2] = hi
    this.view.bigints[cell * 2 + 1] = lo
  }

  /** Write a string/binary cell. */
  setString(cell: number, value: string | Uint8Array): void {
    const bytes = typeof value === 'string' ? utf8.encode(value) : value
    if (this.stringCursor + bytes.length > this.view.strings.length) {
      throw new EncoderCapacityError(
        `string payload exceeds the ${this.sizes.strings}-byte arena; write fewer rows per batch`,
      )
    }
    this.view.strings.set(bytes, this.stringCursor)
    this.view.stringOffsets[cell] = this.stringCursor
    this.view.stringLengths[cell] = bytes.length
    this.stringCursor += bytes.length
  }

  /** Mark a cell as proto-null: the `Value` message is emitted with an empty body. */
  setNull(cell: number): void {
    this.view.nulls[cell] = 1
  }

  /**
   * Encode the batch as a `RowInsertRequest` body (table name + rows).
   *
   * The returned view lives in wasm memory and is only valid until the next `begin()`; callers
   * copy it into their request buffer immediately.
   */
  finish(): Uint8Array {
    const length = this.exports.gtdb_encode_insert(
      this.pointers.output,
      this.sizes.output,
      this.pointers.tableName,
      this.tableNameLength,
      this.rows,
      this.cols,
      this.pointers.tags,
      this.pointers.wires,
      this.pointers.dtypes,
      this.pointers.sems,
      this.pointers.decimalPrecision,
      this.pointers.decimalScale,
      this.pointers.nameOffsets,
      this.pointers.nameLengths,
      this.pointers.names,
      this.pointers.numbers,
      this.pointers.bigints,
      this.pointers.stringOffsets,
      this.pointers.stringLengths,
      this.pointers.strings,
      this.pointers.nulls,
    )
    if (length === 0) {
      throw new EncoderCapacityError(
        `encoded batch does not fit the ${this.sizes.output}-byte output buffer; write fewer rows per batch`,
      )
    }
    return new Uint8Array(this.exports.memory.buffer, this.pointers.output, length)
  }

  /** Allocate or grow the arena for a batch of `rows` × `cols`. */
  private ensure(rows: number, cols: number): void {
    if (rows <= this.capacityRows && cols <= this.capacityCols && this.capacityRows > 0) return

    const nextRows = Math.max(rows, this.capacityRows)
    const nextCols = Math.max(cols, this.capacityCols)
    // String heuristic: 16 bytes per cell, floored at 256 KiB (covers one large payload in a
    // small batch) and capped at 16 MiB.
    const stringBytes = Math.min(MAX_STRING_BYTES, Math.max(MIN_STRING_BYTES, nextRows * nextCols * 16))

    this.release()
    this.sizes = {
      tableName: TABLE_NAME_BYTES,
      tags: nextCols * 4,
      wires: nextCols,
      dtypes: nextCols,
      sems: nextCols,
      decimalPrecision: nextCols,
      decimalScale: nextCols,
      nameOffsets: nextCols * 4,
      nameLengths: nextCols * 4,
      names: NAME_BYTES,
      numbers: nextRows * nextCols * 8,
      bigints: nextRows * nextCols * 2 * 8,
      stringOffsets: nextRows * nextCols * 4,
      stringLengths: nextRows * nextCols * 4,
      strings: stringBytes,
      nulls: nextRows * nextCols,
      output: Math.max(DEFAULT_OUTPUT_BYTES, nextRows * nextCols * 32),
    }

    // Allocate everything first: a later allocation may grow wasm memory and detach views.
    for (const key of keysOf(this.sizes)) {
      const size = this.sizes[key]
      const pointer = this.exports.gtdb_alloc(size)
      if (pointer === 0) throw new EncoderCapacityError(`gtdb-rpc: wasm could not allocate ${size} bytes for ${key}`)
      this.pointers[key] = pointer
    }
    this.capacityRows = nextRows
    this.capacityCols = nextCols
    this.resetViews()
  }

  private resetViews(): void {
    const buffer = this.exports.memory.buffer
    const cells = this.capacityRows * this.capacityCols
    this.view = {
      numbers: new Float64Array(buffer, this.pointers.numbers, cells),
      bigints: new BigInt64Array(buffer, this.pointers.bigints, cells * 2),
      strings: new Uint8Array(buffer, this.pointers.strings, this.sizes.strings),
      stringOffsets: new Uint32Array(buffer, this.pointers.stringOffsets, cells),
      stringLengths: new Uint32Array(buffer, this.pointers.stringLengths, cells),
      nulls: new Uint8Array(buffer, this.pointers.nulls, cells),
    }
  }

  private release(): void {
    for (const key of keysOf(this.pointers)) {
      const pointer = this.pointers[key]
      const size = this.sizes[key]
      if (pointer !== 0 && size > 0) this.exports.gtdb_free(pointer, size)
      this.pointers[key] = 0
    }
  }
}

type Pointers = {
  tableName: number
  tags: number
  wires: number
  dtypes: number
  sems: number
  decimalPrecision: number
  decimalScale: number
  nameOffsets: number
  nameLengths: number
  names: number
  numbers: number
  bigints: number
  stringOffsets: number
  stringLengths: number
  strings: number
  nulls: number
  output: number
}

function emptyPointers(): Pointers {
  return {
    tableName: 0,
    tags: 0,
    wires: 0,
    dtypes: 0,
    sems: 0,
    decimalPrecision: 0,
    decimalScale: 0,
    nameOffsets: 0,
    nameLengths: 0,
    names: 0,
    numbers: 0,
    bigints: 0,
    stringOffsets: 0,
    stringLengths: 0,
    strings: 0,
    nulls: 0,
    output: 0,
  }
}

function keysOf<T extends object>(value: T): (keyof T)[] {
  return Object.keys(value) as (keyof T)[]
}

/**
 * Load the shared encoder instance.
 *
 * Convenience wrapper for callers that do not need an explicit wasm path: the module is loaded
 * once per process and reused by every writer.
 */
export async function loadEncoder(wasmPath?: string | URL): Promise<WasmEncoder> {
  return WasmEncoder.load(wasmPath)
}
