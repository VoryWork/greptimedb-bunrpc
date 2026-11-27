# gtdb-rpc

GreptimeDB gRPC write driver for TypeScript, with the protobuf encoding done in
WebAssembly.

It is a drop-in shaped subset of [`@greptime/ingester`](https://github.com/GreptimeTeam/greptimedb-ingester-ts)'s
gRPC driver — same `Client` / `Table` / `DataType` / `Precision` surface, same error
taxonomy, same retry and endpoint-selection behaviour — but the per-cell encoding path
is a 22 KB `.wasm` module instead of a reflective protobuf runtime.

```ts
import { Client, DataType, Precision, Table } from 'gtdb-rpc'

const client = new Client(Client.create('127.0.0.1:4001').withDatabase('public').build())

const table = Table.new('cpu')
  .addTagColumn('host', DataType.String)
  .addFieldColumn('usage', DataType.Float64)
  .addTimestampColumn('ts', Precision.Millisecond)

table.addRow(['server-01', 75.3, Date.now()])

const affected = await client.write(table) // { value: 1 }
await client.close()
```

## Why

The GreptimeDB row-insert wire format makes **every cell its own protobuf message**
(`Row.values[]` → `Value{ oneof }`). With a general-purpose protobuf runtime that means,
per value: build a message object, `fork()`/`join()` a fresh buffer for its length
prefix, allocate an `8`-byte `Uint8Array` plus a `DataView` for a double, and copy the
payload again at each nesting level.

Measured on a 5,000-row × 22-column batch (`@bufbuild/protobuf` 2.13.0):

| | reference (protobuf) | wasm (this package) |
|---|---:|---:|
| encoding only | ~42,000 rows/s | ~2.0–2.9M rows/s |
| `fork()`/`join()` pairs per batch | 115,024 | 0 |
| bytes allocated and copied | 5.72 MB for 1.19 MB output (4.8×) | 0 (single preallocated buffer) |
| end-to-end, 8 streams × 1,000-row batches, 200k rows | 230,394 rows/s | **1,157,040 rows/s** |

Both writers are given identical tables, batches and stream counts against the same
GreptimeDB instance; row counts are verified through SQL (`bench/throughput.ts`).

## Scope

Implemented (the gRPC write driver):

- `Client.write()` — unary `Handle`, multiple tables per call, auto-retry with endpoint
  exclusion, affected-row accounting.
- `Client.createStreamWriter()` — client-streaming `HandleRequests`, half-close and
  aggregate response.
- `Client.writeObject()` / decorators (`@tableName`, `@tag`, `@field`, `@timestamp`).
- Every column type the reference supports on this path: `Int8/16/32/64`,
  `Uint8/16/32/64`, `Float32/64`, `Bool`, `String`, `Binary`, `Date`, `Datetime`,
  `Timestamp{Second,Millisecond,Microsecond,Nanosecond}`,
  `Time{Second,Millisecond,Microsecond,Nanosecond}`, `Decimal128(p,s)`.
- `Json` columns (the unary path ships them as `string_value`).
- Basic auth, database name, hints metadata, deadlines, abort signals, TLS.
- Retry policy, endpoint selectors (random / round-robin / outlier-detecting).

**Not** implemented, deliberately:

- **Arrow Flight bulk write** (`bulkWrite`, `createBulkStreamWriter`). It needs
  `apache-arrow` + `flatbuffers` — the exact dependency weight this package exists to
  avoid.
- **`Json2` columns**: they embed a nested `JsonValue` message per cell. `DataType.Json2`
  throws a `ValueError` instead of writing something the server would misread.

## Wire compatibility

`@greptime/ingester@0.3.0` and this package must produce **identical bytes** for the same
input. That is enforced mechanically, not by inspection:

```bash
bun scripts/generate-fixtures.ts   # capture reference bytes (devDependency)
bunx vitest run test/unit/conformance.test.ts
```

`test/fixtures/conformance.json` holds the reference client's exact `RequestHeader` and
`GreptimeRequest` bytes for seven cases: all scalar types, all temporal types, decimals
(including negative and zero), proto-null cells, multiple tables in one request, basic
auth, and an empty table. The conformance test rebuilds each case with this package and
asserts byte equality.

The reference implementation's own gRPC test cases are ported under `test/` and run
against this package:

```bash
bunx vitest run test/unit            # 114 tests, no server needed
INTEGRATION=1 bunx vitest run        # + write/stream/hints against a live GreptimeDB
```

## Building

TypeScript + the committed wasm module:

```bash
bun install
bun run build          # tsc → dist/ + dist/encoder.wasm
bun test               # unit + conformance
```

Rebuilding the encoder (only needed when changing `wasm/src/lib.rs`; a Rust toolchain with
the `wasm32-unknown-unknown` target is required, and `wasm/encoder.wasm` is committed so
consumers never need Rust):

```bash
rustup target add wasm32-unknown-unknown
bun run build:wasm     # cargo build --release → wasm/encoder.wasm
```

Note: on a machine with more than one Rust installation, `cargo` must resolve to the
toolchain that has the `wasm32-unknown-unknown` target — check with
`rustc --print sysroot && ls "$(rustc --print sysroot)/lib/rustlib"`.

## Layout

```
src/auth.ts                RequestHeader bytes, hints metadata
src/proto/writer.ts        minimal protobuf writer (header framing)
src/proto/response.ts      minimal protobuf reader (status + affected rows)
src/encoder/arena.ts       wasm module loading + batch arena
src/table/*                table builder, validation, data types
src/table/encode-value.ts  hot path: validate a cell, write it into the arena
src/write/encode.ts        table(s) → GreptimeRequest bytes
src/write/unary.ts         unary Handle path
src/write/stream-writer.ts client-streaming HandleRequests path
src/transport/*            channel pool, retry, endpoint selectors, promise adapter
wasm/src/lib.rs            the encoder
```

## License

Apache-2.0. Substantial portions are derived from
[greptimedb-ingester-ts](https://github.com/GreptimeTeam/greptimedb-ingester-ts); see
`NOTICE`.
