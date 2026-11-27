// Request context (dbname / auth / hints) for the unary and streaming paths.
//
// Upstream (@greptime/ingester) builds proto `RequestHeader` messages for the gRPC paths and
// transport metadata for the Arrow Flight bulk path. This package has no protobuf runtime, so
// the header is carried as a plain object and serialized to bytes on demand
// (`encodeRequestHeader`), while hints still travel in gRPC metadata (that is what the server
// reads for both paths).

import { Metadata } from '@grpc/grpc-js';

import type { AuthConfig, ClientConfig } from './config.js';
import { ValueError } from './errors.js';
import { ProtoWriter } from './proto/writer.js';

/** Authorization carried inside `RequestHeader`. Mirrors `greptime.v1.AuthHeader`. */
export interface RequestAuthHeader {
  readonly authScheme: { readonly case: 'basic'; readonly value: { readonly username: string; readonly password: string } }
}

/** `RequestHeader` in plain-object form. Mirrors `greptime.v1.RequestHeader`. */
export interface RequestHeader {
  readonly dbname: string
  readonly timezone?: string
  readonly tracingContext?: Record<string, string>
  readonly authorization?: RequestAuthHeader
}

function buildAuthHeader(auth: AuthConfig): RequestAuthHeader {
  // Only `basic` is supported; see AuthConfig docs.
  return { authScheme: { case: 'basic', value: { username: auth.username, password: auth.password } } }
}

/** Build the `RequestHeader` value for unary / streaming (HandleRequests) calls. */
export function buildRequestHeader(
  cfg: ClientConfig,
  extras?: { tracingContext?: Record<string, string>; timezone?: string },
): RequestHeader {
  const header: {
    dbname: string
    timezone?: string
    tracingContext?: Record<string, string>
    authorization?: RequestAuthHeader
  } = { dbname: cfg.database }
  if (extras?.timezone !== undefined) header.timezone = extras.timezone
  if (extras?.tracingContext !== undefined) header.tracingContext = extras.tracingContext
  if (cfg.auth !== undefined) header.authorization = buildAuthHeader(cfg.auth)
  return header
}

/**
 * Serialize a `RequestHeader` to protobuf bytes.
 *
 * Field numbers mirror `greptime.v1.RequestHeader`:
 * catalog=1, schema=2, authorization=3, dbname=4, tracing_context=5, timezone=6.
 * Only the fields this driver sets are written; proto3 default-value omissions are the
 * server's expectation as well (an absent `dbname` means "use the connection default").
 */
export function encodeRequestHeader(header: RequestHeader): Uint8Array {
  const writer = new ProtoWriter(64)
  // Fields are emitted in ascending field-number order (authorization=3 before dbname=4).
  // Protobuf itself does not require an order, but matching the reference client byte-for-byte
  // keeps the conformance fixtures meaningful and avoids surprises for any server-side code
  // that hashes or logs the raw request.
  if (header.authorization !== undefined) {
    const { username, password } = header.authorization.authScheme.value
    const basic = new ProtoWriter(48)
    basic.bytesField(1, Buffer.from(username, 'utf8'))
    basic.bytesField(2, Buffer.from(password, 'utf8'))
    const authHeader = new ProtoWriter(64)
    authHeader.messageField(1, basic.finish())
    writer.messageField(3, authHeader.finish())
  }
  writer.bytesField(4, Buffer.from(header.dbname, 'utf8'))
  if (header.tracingContext !== undefined) {
    for (const [key, value] of Object.entries(header.tracingContext)) {
      const entry = new ProtoWriter(32)
      entry.bytesField(1, Buffer.from(key, 'utf8'))
      entry.bytesField(2, Buffer.from(value, 'utf8'))
      writer.messageField(5, entry.finish())
    }
  }
  if (header.timezone !== undefined) {
    writer.bytesField(6, Buffer.from(header.timezone, 'utf8'))
  }
  return writer.finish()
}

/**
 * Build gRPC `Metadata` for the Arrow Flight DoPut bulk path.
 *
 * Arrow Flight messages carry no `RequestHeader`, so dbname + auth travel in transport-level
 * metadata. This matches Rust `src/database.rs:136-153`. The bulk path itself is not part of
 * this package (it needs Arrow), but the metadata shape is kept because it documents the
 * protocol and is cheap to test.
 */
export function buildFlightMetadata(cfg: ClientConfig): Metadata {
  const md = new Metadata()
  md.set('x-greptime-db-name', cfg.database)
  if (cfg.auth !== undefined) {
    md.set('x-greptime-auth', encodeAuthMetadata(cfg.auth))
  }
  return md
}

function encodeAuthMetadata(auth: AuthConfig): string {
  const encoded = Buffer.from(`${auth.username}:${auth.password}`, 'utf8').toString('base64')
  return `Basic ${encoded}`
}

/**
 * Build a `Metadata` carrying GreptimeDB hints for the unary/streaming path.
 *
 * Wire format matches Rust `database.rs:198-211`: a single `x-greptime-hints` header
 * with comma-joined `key=value` pairs. The protocol has no escaping mechanism, so any
 * key or value containing `,` or `=` is rejected with `ValueError` — silently mangling
 * such inputs would produce wrong server-side behavior with no diagnostic.
 *
 * Returns a fresh `Metadata` instance every call. A shared singleton is tempting but
 * brittle — it makes correctness depend on grpc-js cloning request metadata before
 * mutation, an internal invariant we shouldn't rely on. The sub-microsecond allocation
 * cost is invisible next to the surrounding gRPC call.
 */
export function buildHintsMetadata(hints?: Record<string, string>): Metadata {
  if (hints === undefined) return new Metadata()
  const entries = Object.entries(hints)
  if (entries.length === 0) return new Metadata()
  const parts: string[] = []
  for (const [k, v] of entries) {
    if (k.length === 0) {
      throw new ValueError('hint key must not be empty')
    }
    if (k.includes(',') || k.includes('=')) {
      throw new ValueError(`hint key "${k}" contains illegal character ',' or '='`)
    }
    if (v.includes(',') || v.includes('=')) {
      throw new ValueError(`hint value for "${k}" contains illegal character ',' or '='`)
    }
    parts.push(`${k}=${v}`)
  }
  const md = new Metadata()
  md.set('x-greptime-hints', parts.join(','))
  return md
}
