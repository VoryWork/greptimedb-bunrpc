import type { Logger } from './internal/logger.js';
import { type EndpointSelector } from './transport/endpoint-selector.js';
/**
 * Authentication for the ingest client. Only `basic` is supported right now.
 */
export interface AuthConfig {
    readonly kind: 'basic';
    readonly username: string;
    readonly password: string;
}
export type TlsConfig = {
    readonly kind: 'system';
} | {
    readonly kind: 'pem';
    readonly ca?: string | Buffer;
    readonly cert?: string | Buffer;
    readonly key?: string | Buffer;
    readonly serverNameOverride?: string;
} | {
    readonly kind: 'file';
    readonly caPath?: string;
    readonly certPath?: string;
    readonly keyPath?: string;
    readonly serverNameOverride?: string;
};
/**
 * gRPC keepalive configuration
 */
export interface KeepAliveConfig {
    readonly timeMs: number;
    readonly timeoutMs: number;
}
/**
 * Retry policy for writing.
 */
export interface RetryPolicy {
    readonly maxAttempts: number;
    readonly initialBackoffMs: number;
    readonly maxBackoffMs: number;
    readonly backoffMultiplier: number;
    readonly jitter: 'full' | 'none';
    readonly mode: 'aggressive' | 'conservative';
}
export declare const DEFAULT_RETRY_POLICY: RetryPolicy;
export type GrpcCompression = 'none' | 'gzip' | 'deflate';
export interface ClientConfig {
    readonly endpoints: readonly string[];
    readonly database: string;
    readonly auth?: AuthConfig;
    readonly tls?: TlsConfig;
    readonly timeoutMs: number;
    readonly keepAlive: KeepAliveConfig;
    readonly maxReceiveMessageSize: number;
    readonly maxSendMessageSize: number;
    readonly grpcCompression: GrpcCompression;
    readonly userAgent: string;
    readonly logger?: Logger;
    readonly retry: RetryPolicy;
    /**
     * Strategy for picking an endpoint per call across `endpoints`. Optional so hand-written
     * `ClientConfig` literals stay valid; `ConfigBuilder.build()` fills a {@link RandomSelector}
     * default and `Client` falls back to one if it is still absent.
     */
    readonly endpointSelector?: EndpointSelector;
    /**
     * Path to `encoder.wasm`. Optional: by default the module shipped next to the built package
     * (or in the source tree during development) is used. Set it to pin a specific build.
     */
    readonly wasmPath?: string;
}
export declare class ConfigBuilder {
    private _endpoints;
    private _database;
    private _auth?;
    private _tls?;
    private _timeoutMs;
    private _keepAlive;
    private _maxReceiveMessageSize;
    private _maxSendMessageSize;
    private _grpcCompression;
    private _userAgent;
    private _logger?;
    private _retry;
    private _endpointSelector?;
    /** Create a configuration builder with a single endpoint. */
    static create(endpoint: string): ConfigBuilder;
    /** Create a configuration builder with one or more endpoints. */
    static createWithEndpoints(...endpoints: string[]): ConfigBuilder;
    withEndpoints(...endpoints: string[]): this;
    withDatabase(db: string): this;
    withBasicAuth(username: string, password: string): this;
    withTls(tls: TlsConfig): this;
    withTimeout(ms: number): this;
    withKeepAlive(timeMs: number, timeoutMs: number): this;
    withMaxMessageSize(receiveBytes: number, sendBytes?: number): this;
    withGrpcCompression(c: GrpcCompression): this;
    withUserAgent(ua: string): this;
    withLogger(l: Logger): this;
    withRetry(retry: Partial<RetryPolicy>): this;
    /**
     * Set the endpoint selection strategy (default {@link RandomSelector}). Use
     * `roundRobinSelector()` for even rotation or `outlierDetectingSelector()` for health-aware
     * ejection. A stateful selector instance must not be shared across `ConfigBuilder`s with
     * different endpoint sets.
     */
    withEndpointSelector(selector: EndpointSelector): this;
    build(): ClientConfig;
}
//# sourceMappingURL=config.d.ts.map