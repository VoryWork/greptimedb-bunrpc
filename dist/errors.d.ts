export declare abstract class IngesterError extends Error {
    abstract readonly kind: string;
    protected constructor(message: string, cause?: unknown);
}
/** Invalid user-supplied configuration (TLS paths, endpoints, etc.). NOT retriable. */
export declare class ConfigError extends IngesterError {
    readonly kind: "config";
    constructor(message: string, cause?: unknown);
}
/** Schema validation failure (duplicate columns, wrong row length, etc.). NOT retriable. */
export declare class SchemaError extends IngesterError {
    readonly kind: "schema";
    constructor(message: string, cause?: unknown);
}
/** Value conversion failure (bigint overflow, wrong JS type for column, etc.). NOT retriable. */
export declare class ValueError extends IngesterError {
    readonly kind: "value";
    constructor(message: string, cause?: unknown);
}
/**
 * Invalid call in the current object state — e.g., using a closed `Client`,
 * writing to a finished `StreamWriter`, or sending frames after cancel.
 * NOT retriable.
 */
export declare class StateError extends IngesterError {
    readonly kind: "state";
    constructor(message: string, cause?: unknown);
}
/** gRPC transport-level error. Carries the numeric grpc status code. */
export declare class TransportError extends IngesterError {
    readonly kind: "transport";
    readonly grpcCode: number;
    constructor(message: string, grpcCode: number, cause?: unknown);
}
/** Business-level error from the GreptimeDB server. */
export declare class ServerError extends IngesterError {
    readonly kind: "server";
    readonly statusCode: number;
    constructor(message: string, statusCode: number, cause?: unknown);
}
/** Timeout waiting for a response (client-side deadline). */
export declare class TimeoutError extends IngesterError {
    readonly kind: "timeout";
    constructor(message: string, cause?: unknown);
}
/** Operation was aborted via AbortSignal. */
export declare class AbortedError extends IngesterError {
    readonly kind: "aborted";
    constructor(message: string, cause?: unknown);
}
/** Bulk Arrow Flight path error. Optionally tagged with the DoPut request id. */
export declare class BulkError extends IngesterError {
    readonly kind: "bulk";
    readonly requestId?: number;
    constructor(message: string, requestId?: number, cause?: unknown);
}
/**
 * GreptimeDB business status codes, mirrored from
 * `src/common/error/src/status_code.rs`. They arrive in the gRPC response header
 * (`header.status.status_code`) and surface as {@link ServerError.statusCode}. Exposed so
 * callers can match on `serverError.statusCode` without hard-coding magic numbers.
 */
export declare const GreptimeStatusCode: {
    readonly Success: 0;
    readonly Unknown: 1000;
    readonly Unsupported: 1001;
    readonly Unexpected: 1002;
    readonly Internal: 1003;
    readonly InvalidArguments: 1004;
    readonly Cancelled: 1005;
    readonly IllegalState: 1006;
    readonly External: 1007;
    readonly DeadlineExceeded: 1008;
    readonly Suspended: 1009;
    readonly InvalidSyntax: 2000;
    readonly PlanQuery: 3000;
    readonly EngineExecuteQuery: 3001;
    readonly TableAlreadyExists: 4000;
    readonly TableNotFound: 4001;
    readonly TableColumnNotFound: 4002;
    readonly TableColumnExists: 4003;
    readonly DatabaseNotFound: 4004;
    readonly RegionNotFound: 4005;
    readonly RegionAlreadyExists: 4006;
    readonly RegionReadonly: 4007;
    readonly RegionNotReady: 4008;
    readonly RegionBusy: 4009;
    readonly TableUnavailable: 4010;
    readonly DatabaseAlreadyExists: 4011;
    readonly StorageUnavailable: 5000;
    readonly RequestOutdated: 5001;
    readonly RuntimeResourcesExhausted: 6000;
    readonly RateLimited: 6001;
    readonly UserNotFound: 7000;
    readonly UnsupportedPasswordType: 7001;
    readonly UserPasswordMismatch: 7002;
    readonly AuthHeaderNotFound: 7003;
    readonly InvalidAuthHeader: 7004;
    readonly AccessDenied: 7005;
    readonly PermissionDenied: 7006;
    readonly FlowAlreadyExists: 8000;
    readonly FlowNotFound: 8001;
    readonly TriggerAlreadyExists: 9000;
    readonly TriggerNotFound: 9001;
};
export type GreptimeStatusCode = (typeof GreptimeStatusCode)[keyof typeof GreptimeStatusCode];
/** True if a server-side status code denotes a transient, retriable condition. */
export declare function isRetryableStatusCode(code: number): boolean;
/**
 * Classify whether an error is worth retrying.
 *
 * - `ServerError` is authoritative in both modes: only the transient GreptimeDB status
 *   codes ({@link isRetryableStatusCode}) retry; business errors (InvalidArguments,
 *   TableNotFound, auth failures, ...) never do.
 * - `TimeoutError` (a client-side `DEADLINE_EXCEEDED`) is NOT retriable in either mode:
 *   `timeoutMs` is the caller's hard latency budget for the write, and each attempt resets
 *   that deadline (see `unaryCall`), so retrying would silently multiply the budget by
 *   `maxAttempts` — and usually time out again. A timeout reflects the caller's clock, not
 *   a transient server/network condition.
 * - `aggressive` (default): retries any of the SDK's own errors (`IngesterError` subclasses,
 *   chiefly `TransportError`) except the local config/schema/value/state errors and client
 *   timeouts listed above. Foreign throws (plain `Error`, non-`Error` values) are never retried.
 * - `conservative`: retry only transient transport conditions
 *   (UNAVAILABLE / RESOURCE_EXHAUSTED / ABORTED / UNKNOWN).
 */
export type RetryMode = 'aggressive' | 'conservative';
export declare function isRetriable(err: unknown, mode?: RetryMode): boolean;
/**
 * True if `err` indicates the endpoint itself is unhealthy and should be temporarily
 * avoided by a health-aware {@link EndpointSelector}. Only transport-level connectivity /
 * capacity errors qualify. A client-side TimeoutError does NOT: it reflects the caller's
 * own deadline (`timeoutMs`), not the endpoint's health, so a tight caller deadline must
 * never eject an otherwise-healthy endpoint. A server business error — even a retriable one
 * like `RegionBusy` — likewise means the endpoint is alive and routing correctly.
 */
export declare function isEndpointFailure(err: unknown): boolean;
//# sourceMappingURL=errors.d.ts.map