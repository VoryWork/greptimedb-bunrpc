// Regenerate `test/fixtures/conformance.json` from the reference implementation.
//
// Why: the point of this package is to be wire-compatible with
// `@greptime/ingester`'s gRPC driver, but without its protobuf runtime. "Compatible" is only
// meaningful if it can be checked mechanically, so the fixtures below are the reference
// client's *exact request bytes* for a matrix of column types and edge cases. The conformance
// test rebuilds the same tables with this package and asserts byte equality.
//
// Run: bun scripts/generate-fixtures.ts
// Requires the `@greptime/ingester` devDependency (pinned to the version we mirror).

import { writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const fixturePath = resolve(here, '../test/fixtures/conformance.json')

// The reference SDK is a devDependency installed for fixture generation only. Its package
// `exports` map exposes just the root entry point, so the internal modules this script needs
// (encodeTables, the generated descriptors, the Table builder) are imported by absolute path
// into the installed dist. Keeping the fixtures honest about *which* implementation produced
// them matters more than import style here.
const nodeModules = resolve(here, '../node_modules')
const loadFrom = <T>(base: string, relative: string): Promise<T> =>
  import(pathToFileURL(join(base, relative)).href) as Promise<T>
const load = <T>(relative: string): Promise<T> =>
  loadFrom<T>(resolve(nodeModules, '@greptime/ingester/dist/esm'), relative)
const { create, toBinary } = await loadFrom<ProtoRuntime>(resolve(nodeModules, '@bufbuild/protobuf/dist/esm'), 'index.js')

interface ProtoRuntime {
  create: <T>(schema: unknown, value: unknown) => T
  toBinary: (schema: unknown, message: unknown) => Uint8Array
}
// bufbuild is imported from the hoisted root node_modules (see loadFrom above).
const common = await load<Record<string, any>>('generated/greptime/v1/common_pb.js')
const database = await load<Record<string, any>>('generated/greptime/v1/database_pb.js')
const { encodeTables } = await load<{ encodeTables: (tables: unknown[]) => unknown }>('write/encode.js')
const { Table } = await load<{ Table: any }>('table/index.js')
const { DataType } = await load<{ DataType: Record<string, string> }>('table/data-type.js')

const RequestHeaderSchema = common.RequestHeaderSchema
const GreptimeRequestSchema = database.GreptimeRequestSchema

/** A cell description that survives JSON but still pins the JS type the encoder receives. */
type CellSpec =
  | null
  | boolean
  | number
  | string
  | { $bigint: string }
  | { $decimal: string }
  | { $bytes: number[] }
  | { $date: string }

interface ColumnSpec {
  name: string
  /** `DataType` member name, e.g. `Float64` */
  type: string
  /** Semantic role: GreptimeDB requires exactly one timestamp column per table. */
  role: 'tag' | 'field' | 'timestamp'
  decimal?: { precision: number; scale: number }
}

interface TableSpec {
  name: string
  columns: ColumnSpec[]
  rows: CellSpec[][]
}

interface CaseSpec {
  name: string
  database: string
  auth?: { username: string; password: string }
  tables: TableSpec[]
}

const PRECISION: Record<string, string> = {
  TimestampSecond: 'Second',
  TimestampMillisecond: 'Millisecond',
  TimestampMicrosecond: 'Microsecond',
  TimestampNanosecond: 'Nanosecond',
}

const SDK_DATA_TYPE = DataType

function toJs(spec: CellSpec): unknown {
  if (spec === null || typeof spec === 'boolean' || typeof spec === 'number' || typeof spec === 'string') return spec
  if ('$bigint' in spec) return BigInt(spec.$bigint)
  if ('$decimal' in spec) return spec.$decimal
  if ('$bytes' in spec) return new Uint8Array(spec.$bytes)
  if ('$date' in spec) return new Date(spec.$date)
  throw new Error(`unknown cell spec ${JSON.stringify(spec)}`)
}

function buildSdkTable(table: TableSpec): any {
  const sdk = Table.new(table.name)
  for (const column of table.columns) {
    if (column.decimal !== undefined) {
      sdk.addDecimalFieldColumn(column.name, column.decimal.precision, column.decimal.scale)
    } else if (column.type === 'TimestampSecond' || column.type === 'TimestampMillisecond' ||
      column.type === 'TimestampMicrosecond' || column.type === 'TimestampNanosecond') {
      // GreptimeDB allows exactly one timestamp-role column; extra timestamp-typed columns are
      // regular fields (their value is still the corresponding int64 unit count).
      if (column.role === 'timestamp') sdk.addTimestampColumn(column.name, PRECISION[column.type])
      else sdk.addFieldColumn(column.name, SDK_DATA_TYPE[column.type])
    } else if (column.role === 'tag') {
      sdk.addTagColumn(column.name, SDK_DATA_TYPE[column.type])
    } else {
      sdk.addFieldColumn(column.name, SDK_DATA_TYPE[column.type])
    }
  }
  for (const row of table.rows) sdk.addRow(row.map(toJs))
  return sdk
}

function buildHeaderBytes(testCase: CaseSpec): Uint8Array {
  const header = create(RequestHeaderSchema, {
    dbname: testCase.database,
    ...(testCase.auth !== undefined
      ? {
          authorization: {
            authScheme: {
              case: 'basic',
              value: { username: testCase.auth.username, password: testCase.auth.password },
            },
          },
        }
      : {}),
  })
  return toBinary(RequestHeaderSchema, header)
}

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

const tags = (name: string, type: string): ColumnSpec => ({ name, type, role: 'tag' } as ColumnSpec)
const fields = (name: string, type: string): ColumnSpec => ({ name, type, role: 'field' } as ColumnSpec)
const timestamp = (name: string, type: string): ColumnSpec => ({ name, type, role: 'timestamp' } as ColumnSpec)

const cases: CaseSpec[] = [
  {
    name: 'scalars',
    database: 'db1',
    tables: [
      {
        name: 'd_scalars',
        columns: [
          tags('device_id', 'String'),
          timestamp('ts', 'TimestampMillisecond'),
          fields('i8', 'Int8'),
          fields('i16', 'Int16'),
          fields('i32', 'Int32'),
          fields('i64', 'Int64'),
          fields('u8', 'Uint8'),
          fields('u16', 'Uint16'),
          fields('u32', 'Uint32'),
          fields('u64', 'Uint64'),
          fields('f32', 'Float32'),
          fields('f64', 'Float64'),
          fields('flag', 'Bool'),
          fields('label', 'String'),
          fields('blob', 'Binary'),
          fields('day', 'Date'),
        ],
        rows: [
          ['dev-1', 1_700_000_000_000, -128, -32768, -2147483648, { $bigint: '-9223372036854775808' }, 255, 65535, 4294967295, { $bigint: '18446744073709551615' }, 1.5, -2.25, true, 'hello', { $bytes: [1, 2, 3] }, 19724],
          ['dev-2', 1_700_000_001_000, 127, 32767, 2147483647, { $bigint: '9223372036854775807' }, 0, 0, 0, { $bigint: '0' }, 0, 0, false, '世界', { $bytes: [] }, 0],
        ],
      },
    ],
  },
  {
    name: 'temporal',
    database: 'db1',
    tables: [
      {
        name: 'd_temporal',
        columns: [
          tags('device_id', 'String'),
          timestamp('ts', 'TimestampMicrosecond'),
          fields('ts_s', 'TimestampSecond'),
          fields('ts_ms', 'TimestampMillisecond'),
          fields('ts_us', 'TimestampMicrosecond'),
          fields('ts_ns', 'TimestampNanosecond'),
          fields('time_s', 'TimeSecond'),
          fields('time_ms', 'TimeMillisecond'),
          fields('time_us', 'TimeMicrosecond'),
          fields('time_ns', 'TimeNanosecond'),
          fields('dt', 'Datetime'),
        ],
        rows: [
          [
            'dev-1',
            { $date: '2026-11-28T05:00:00.123Z' },
            { $date: '2026-11-28T05:00:00.123Z' },
            { $bigint: '1700000000123' },
            { $bigint: '1700000000123000' },
            { $bigint: '1700000000123000000' },
            { $bigint: '3600' },
            { $bigint: '3600000' },
            { $bigint: '3600000000' },
            { $bigint: '3600000000000' },
            { $bigint: '1700000000123000' },
          ],
        ],
      },
    ],
  },
  {
    name: 'decimal',
    database: 'metrics',
    tables: [
      {
        name: 'd_decimal',
        columns: [
          tags('device_id', 'String'),
          timestamp('ts', 'TimestampMillisecond'),
          { name: 'amount', type: 'Decimal128', decimal: { precision: 38, scale: 10 }, role: 'field' } as ColumnSpec,
        ],
        rows: [
          ['dev-1', 1_700_000_000_000, { $decimal: '123.4567890123' }],
          ['dev-1', 1_700_000_001_000, { $decimal: '-0.0000000001' }],
          ['dev-1', 1_700_000_002_000, { $decimal: '0' }],
          ['dev-1', 1_700_000_003_000, { $decimal: '-99999999999999999999.9999999999' }],
        ],
      },
    ],
  },
  {
    name: 'nulls',
    database: 'db1',
    tables: [
      {
        name: 'd_nulls',
        columns: [
          tags('device_id', 'String'),
          timestamp('ts', 'TimestampMillisecond'),
          fields('value', 'Float64'),
          fields('label', 'String'),
        ],
        rows: [
          ['dev-1', 1_700_000_000_000, null, null],
          ['dev-1', 1_700_000_001_000, 1.5, 'x'],
        ],
      },
    ],
  },
  {
    name: 'multi-table',
    database: 'db1',
    tables: [
      {
        name: 'd_multi_a',
        columns: [tags('device_id', 'String'), timestamp('ts', 'TimestampMillisecond'), fields('v', 'Float64')],
        rows: [['a', 1_700_000_000_000, 1]],
      },
      {
        name: 'd_multi_b',
        columns: [tags('device_id', 'String'), timestamp('ts', 'TimestampMillisecond'), fields('n', 'Int32')],
        rows: [
          ['b', 1_700_000_000_000, 7],
          ['b', 1_700_000_001_000, -7],
        ],
      },
    ],
  },
  {
    name: 'auth',
    database: 'secure',
    auth: { username: 'alice', password: 'pw' },
    tables: [
      {
        name: 'd_auth',
        columns: [tags('device_id', 'String'), timestamp('ts', 'TimestampMillisecond'), fields('v', 'Float64')],
        rows: [['a', 1_700_000_000_000, 42.5]],
      },
    ],
  },
  {
    name: 'empty-table',
    database: 'db1',
    tables: [
      {
        name: 'd_empty',
        columns: [tags('device_id', 'String'), timestamp('ts', 'TimestampMillisecond'), fields('v', 'Float64')],
        rows: [],
      },
    ],
  },
]

const fixtures = cases.map((testCase) => {
  const tables = testCase.tables.map(buildSdkTable)
  const headerBytes = buildHeaderBytes(testCase)
  const request = create(GreptimeRequestSchema, {
    header: create(RequestHeaderSchema, {
      dbname: testCase.database,
      ...(testCase.auth !== undefined
        ? {
            authorization: {
              authScheme: {
                case: 'basic',
                value: { username: testCase.auth.username, password: testCase.auth.password },
              },
            },
          }
        : {}),
    }),
    request: { case: 'rowInserts', value: encodeTables(tables) },
  })
  return {
    name: testCase.name,
    database: testCase.database,
    ...(testCase.auth !== undefined ? { auth: testCase.auth } : {}),
    tables: testCase.tables,
    headerHex: toHex(headerBytes),
    requestHex: toHex(toBinary(GreptimeRequestSchema, request)),
  }
})

writeFileSync(fixturePath, `${JSON.stringify({ generatedFrom: '@greptime/ingester@0.3.0', fixtures }, null, 2)}\n`)
console.log(`[fixtures] wrote ${fixtures.length} cases to ${fixturePath}`)
