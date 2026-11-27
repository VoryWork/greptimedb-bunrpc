import { Metadata } from '@grpc/grpc-js';
import type { ClientConfig } from './config.js';
/** Authorization carried inside `RequestHeader`. Mirrors `greptime.v1.AuthHeader`. */
export interface RequestAuthHeader {
    readonly authScheme: {
        readonly case: 'basic';
        readonly value: {
            readonly username: string;
            readonly password: string;
        };
    };
}
/** `RequestHeader` in plain-object form. Mirrors `greptime.v1.RequestHeader`. */
export interface RequestHeader {
    readonly dbname: string;
    readonly timezone?: string;
    readonly tracingContext?: Record<string, string>;
    readonly authorization?: RequestAuthHeader;
}
/** Build the `RequestHeader` value for unary / streaming (HandleRequests) calls. */
export declare function buildRequestHeader(cfg: ClientConfig, extras?: {
    tracingContext?: Record<string, string>;
    timezone?: string;
}): RequestHeader;
/**
 * Serialize a `RequestHeader` to protobuf bytes.
 *
 * Field numbers mirror `greptime.v1.RequestHeader`:
 * catalog=1, schema=2, authorization=3, dbname=4, tracing_context=5, timezone=6.
 * Only the fields this driver sets are written; proto3 default-value omissions are the
 * server's expectation as well (an absent `dbname` means "use the connection default").
 */
export declare function encodeRequestHeader(header: RequestHeader): Uint8Array;
/**
 * Build gRPC `Metadata` for the Arrow Flight DoPut bulk path.
 *
 * Arrow Flight messages carry no `RequestHeader`, so dbname + auth travel in transport-level
 * metadata. This matches Rust `src/database.rs:136-153`. The bulk path itself is not part of
 * this package (it needs Arrow), but the metadata shape is kept because it documents the
 * protocol and is cheap to test.
 */
export declare function buildFlightMetadata(cfg: ClientConfig): Metadata;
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
export declare function buildHintsMetadata(hints?: Record<string, string>): Metadata;
//# sourceMappingURL=auth.d.ts.map