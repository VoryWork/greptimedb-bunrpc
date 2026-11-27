// Throughput benchmark: this package vs the reference implementation.
//
// Same server, same schema, same rows, same batch size, same number of concurrent streams. The
// only difference is the client: one encodes with the wasm module (this package), the other with
// @bufbuild/protobuf (the reference). Rows are counted back through the HTTP SQL endpoint, so a
// "fast" run that silently dropped rows is visible.
//
// Run: bun bench/throughput.ts   (needs a live GreptimeDB on 127.0.0.1:4001 + HTTP 4000)

import { createRequire } from 'node:module'

import { Client as ReferenceClient } from '@greptime/ingester'

import { Client } from '../src/index.js'
import { DataType, Precision } from '../src/table/data-type.js'
import { Table } from '../src/table/table.js'

const ENDPOINT = process.env.GREPTIMEDB_ENDPOINT ?? '127.0.0.1:4001'
const HTTP = process.env.GREPTIMEDB_HTTP ?? 'http://127.0.0.1:4000'
const ROWS = Number(process.env.ROWS ?? 200_000)
const BATCH = Number(process.env.BATCH ?? 1_000)
const STREAMS = Number(process.env.STREAMS ?? 8)
const BASE_TS = 1_700_000_000_000

const require = createRequire(import.meta.url)
// The reference SDK is a devDependency; its package `exports` hides the internal Table builder,
// so the benchmark imports the installed dist directly.
const sdkDist = require.resolve('@greptime/ingester/package.json').replace(/package\.json$/, 'dist/esm')
const reference = (await import(`${sdkDist}/table/index.js`)) as {
  Table: { new: (name: string) => ReferenceTable }
  DataType: Record<string, unknown>
  Precision: Record<string, unknown>
}

interface ReferenceTable {
  addTagColumn: (name: string, type: unknown) => ReferenceTable
  addFieldColumn: (name: string, type: unknown) => ReferenceTable
  addTimestampColumn: (name: string, precision?: unknown) => ReferenceTable
  addRow: (values: unknown[]) => ReferenceTable
}

/** Table builder shim so the two implementations run through identical harness code. */
interface TableFactory {
  label: string
  newTable: (name: string) => any
  addTag: (table: any, name: string) => void
  addField: (table: any, name: string) => void
  addTimestamp: (table: any, name: string) => void
}

const FACTORIES: Record<'wasm' | 'protobuf', TableFactory> = {
  wasm: {
    label: 'wasm (gtdb-rpc)',
    newTable: (name) => Table.new(name),
    addTag: (table, name) => table.addTagColumn(name, DataType.String),
    addField: (table, name) => table.addFieldColumn(name, DataType.Float64),
    addTimestamp: (table, name) => table.addTimestampColumn(name, Precision.Millisecond),
  },
  protobuf: {
    label: 'protobuf (reference)',
    newTable: (name) => reference.Table.new(name),
    addTag: (table, name) => table.addTagColumn(name, reference.DataType.String),
    addField: (table, name) => table.addFieldColumn(name, reference.DataType.Float64),
    addTimestamp: (table, name) => table.addTimestampColumn(name, reference.Precision.Millisecond),
  },
}

async function runSql(database: string, statement: string): Promise<unknown[][]> {
  const response = await fetch(`${HTTP}/v1/sql?db=${encodeURIComponent(database)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `sql=${encodeURIComponent(statement)}`,
  })
  const json = (await response.json()) as {
    output?: { records?: { rows: unknown[][] } }[]
    error?: string
  }
  if (json.error !== undefined) throw new Error(`${json.error} (${statement})`)
  return json.output?.[0]?.records?.rows ?? []
}

async function adminSql(statement: string): Promise<void> {
  await fetch(`${HTTP}/v1/sql`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: `sql=${encodeURIComponent(statement)}`,
  })
}

/** Build one batch table (`size` rows) for the given implementation. */
function buildBatch(factory: TableFactory, tableName: string, startRow: number, size: number): unknown {
  const table = factory.newTable(tableName)
  factory.addTag(table, 'device_id')
  factory.addField(table, 'value')
  factory.addTimestamp(table, 'ts')
  for (let index = 0; index < size; index += 1) {
    const absolute = startRow + index
    table.addRow([`dev-${absolute % 50}`, absolute * 0.5, BASE_TS + absolute * 1_000])
  }
  return table
}

interface StreamLike {
  write: (table: unknown) => Promise<void>
  finish: () => Promise<unknown>
}

async function measure(
  factory: TableFactory,
  client: { createStreamWriter: () => StreamLike },
  tableName: string,
): Promise<void> {
  const database = 'public'

  const streams = Array.from({ length: STREAMS }, () => client.createStreamWriter())
  const perStream = Math.floor(ROWS / STREAMS)

  const started = performance.now()
  await Promise.all(
    streams.map(async (stream, streamIndex) => {
      const base = streamIndex * perStream
      for (let offset = 0; offset < perStream; offset += BATCH) {
        const size = Math.min(BATCH, perStream - offset)
        await stream.write(buildBatch(factory, tableName, base + offset, size))
      }
    }),
  )
  await Promise.all(streams.map((stream) => stream.finish()))
  const elapsed = performance.now() - started

  const counted = await runSql(database, `SELECT COUNT(*) AS c FROM "${tableName}"`)
  const stored = Number(counted[0]?.[0] ?? -1)
  console.log(
    JSON.stringify({
      implementation: factory.label,
      streams: STREAMS,
      batch: BATCH,
      rows: Math.floor(ROWS / STREAMS) * STREAMS,
      stored,
      lost: Math.floor(ROWS / STREAMS) * STREAMS - stored,
      seconds: Number((elapsed / 1000).toFixed(2)),
      rowsPerSecond: Math.round((Math.floor(ROWS / STREAMS) * STREAMS) / (elapsed / 1000)),
    }),
  )
  await adminSql(`DROP TABLE IF EXISTS "${tableName}"`)
}

const wasmClient = new Client(Client.create(ENDPOINT).withDatabase('public').build())
const referenceClient = new ReferenceClient(ReferenceClient.create(ENDPOINT).withDatabase('public').build())

await measure(FACTORIES.wasm, wasmClient as never, 'd_bench_wasm')
await measure(FACTORIES.protobuf, referenceClient as never, 'd_bench_ref')

await wasmClient.close()
await referenceClient.close()
