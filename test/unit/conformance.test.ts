// Wire-level conformance against the reference implementation.
//
// `test/fixtures/conformance.json` holds the *exact request bytes* produced by
// `@greptime/ingester@0.3.0` for a matrix of column types and edge cases (see
// `scripts/generate-fixtures.ts`). This suite rebuilds the same tables with this package and
// asserts byte-for-byte equality, which is the only mechanical proof that the WebAssembly
// encoder produces what a real GreptimeDB client would have sent.
//
// If an assertion here fails, the wire format changed — never "update the fixture" without
// regenerating it from the reference client, otherwise the test stops meaning anything.

import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { beforeAll, describe, expect, it } from 'vitest'

import { encodeRequestHeader, type RequestHeader } from '../../src/auth.js'
import { loadEncoder, type WasmEncoder } from '../../src/encoder/arena.js'
import { DataType, Precision } from '../../src/table/data-type.js'
import { Table } from '../../src/table/table.js'
import { encodeTables } from '../../src/write/encode.js'

type CellSpec =
  | null
  | boolean
  | number
  | string
  | { $bigint: string }
  | { $decimal: string }
  | { $bytes: number[] }
  | { $date: string }

interface ColumnFixture {
  name: string
  type: string
  role: 'tag' | 'field' | 'timestamp'
  decimal?: { precision: number; scale: number }
}

interface TableFixture {
  name: string
  columns: ColumnFixture[]
  rows: CellSpec[][]
}

interface Fixture {
  name: string
  database: string
  auth?: { username: string; password: string }
  tables: TableFixture[]
  headerHex: string
  requestHex: string
}

const fixturePath = resolve(dirname(fileURLToPath(import.meta.url)), '../fixtures/conformance.json')
const { fixtures } = JSON.parse(readFileSync(fixturePath, 'utf8')) as { fixtures: Fixture[] }

const PRECISION: Record<string, Precision> = {
  TimestampSecond: Precision.Second,
  TimestampMillisecond: Precision.Millisecond,
  TimestampMicrosecond: Precision.Microsecond,
  TimestampNanosecond: Precision.Nanosecond,
}

function toJs(spec: CellSpec): unknown {
  if (spec === null || typeof spec === 'boolean' || typeof spec === 'number' || typeof spec === 'string') return spec
  if ('$bigint' in spec) return BigInt(spec.$bigint)
  if ('$decimal' in spec) return spec.$decimal
  if ('$bytes' in spec) return new Uint8Array(spec.$bytes)
  if ('$date' in spec) return new Date(spec.$date)
  throw new Error(`unknown cell spec ${JSON.stringify(spec)}`)
}

function buildTable(fixture: TableFixture): Table {
  const table = Table.new(fixture.name)
  for (const column of fixture.columns) {
    const dataType = DataType[column.type as keyof typeof DataType]
    if (column.decimal !== undefined) {
      table.addDecimalFieldColumn(column.name, column.decimal.precision, column.decimal.scale)
    } else if (column.role === 'timestamp') {
      table.addTimestampColumn(column.name, PRECISION[column.type])
    } else if (column.role === 'tag') {
      table.addTagColumn(column.name, dataType)
    } else {
      table.addFieldColumn(column.name, dataType)
    }
  }
  for (const row of fixture.rows) table.addRow(row.map(toJs))
  return table
}

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

describe('wire conformance with @greptime/ingester@0.3.0', () => {
  let encoder: WasmEncoder

  beforeAll(async () => {
    encoder = await loadEncoder()
  })

  for (const fixture of fixtures) {
    it(`${fixture.name}: RequestHeader bytes match`, () => {
      const header: RequestHeader = {
        dbname: fixture.database,
        ...(fixture.auth !== undefined
          ? { authorization: { authScheme: { case: 'basic' as const, value: fixture.auth } } }
          : {}),
      }
      expect(toHex(encodeRequestHeader(header))).toBe(fixture.headerHex)
    })

    it(`${fixture.name}: full GreptimeRequest bytes match`, () => {
      const header: RequestHeader = {
        dbname: fixture.database,
        ...(fixture.auth !== undefined
          ? { authorization: { authScheme: { case: 'basic' as const, value: fixture.auth } } }
          : {}),
      }
      const headerBytes = encodeRequestHeader(header)
      const request = encodeTables(encoder, headerBytes, fixture.tables.map(buildTable))
      expect(toHex(request)).toBe(fixture.requestHex)
    })
  }
})
