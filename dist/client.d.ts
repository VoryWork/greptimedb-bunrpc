import { ConfigBuilder, type ClientConfig } from './config.js';
import type { Table } from './table/table.js';
import { StreamWriter, type StreamOptions } from './write/stream-writer.js';
import { type WriteOptions } from './write/unary.js';
import type { AffectedRows } from './write/affected-rows.js';
/**
 * GreptimeDB ingest client. Thread-safe, reusable across async operations — internally
 * maintains a `ChannelPool` keyed by endpoint.
 */
export declare class Client {
    private readonly cfg;
    private readonly pool;
    private readonly logger;
    private readonly selector;
    private _closed;
    constructor(cfg: ClientConfig);
    /**
     * Maps a single endpoint-bound outcome to the selector's health hooks. Three-way, so a
     * client-side error (encode / validation / abort) — where the endpoint was never involved —
     * emits no signal and cannot spuriously reset or eject a peer:
     *   - success, or a `ServerError` (the endpoint answered, proving it is alive) → reportSuccess
     *   - an endpoint-level transport failure ({@link isEndpointFailure}) → reportFailure
     *   - anything else → neutral
     */
    private endpointOutcomeHook;
    /**
     * Guard used by every public write/stream/bulk method. Calls made after `close()`
     * must fail deterministically — otherwise the channel pool would silently recreate
     * a channel and the call would "succeed" against a pool the caller asked to stop.
     */
    private ensureOpen;
    /** Shortcut that returns a `ConfigBuilder` seeded with a single endpoint. */
    static create(endpoint: string): ConfigBuilder;
    /**
     * Send one or more `Table`s in a single unary insert. Retries are applied per the
     * configured `RetryPolicy`. Rejects with an `IngesterError` subclass on failure.
     */
    write(tables: Table | readonly Table[], opts?: WriteOptions): Promise<AffectedRows>;
    /**
     * Send decorator-annotated object instances. Instances are grouped by class into one
     * `Table` per distinct class, then sent in a single unary insert.
     */
    writeObject(instances: readonly object[], opts?: WriteOptions): Promise<AffectedRows>;
    /**
     * Open a client-streaming writer (`HandleRequests`). Call `write(tables)` repeatedly,
     * then `finish()` to half-close and receive the aggregate `AffectedRows`.
     *
     * Streaming is not auto-retried. On a transport error the writer's session is dead;
     * rebuilding is simply calling `createStreamWriter()` again — the configured
     * `EndpointSelector` re-picks a peer, and a health-aware selector steers away from the
     * endpoint that just failed.
     */
    createStreamWriter(opts?: StreamOptions): StreamWriter;
    /**
     * Release all channels and mark the client as terminal. Any subsequent write,
     * streaming, or bulk call throws `StateError`. Idempotent: a second `close()`
     * call is a no-op.
     */
    close(): Promise<void>;
    isClosed(): boolean;
}
//# sourceMappingURL=client.d.ts.map