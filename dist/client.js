import { ConfigBuilder } from './config.js';
import { isEndpointFailure, ServerError, StateError } from './errors.js';
import { NOOP_LOGGER } from './internal/logger.js';
import { ChannelPool } from './transport/channel.js';
import { RandomSelector, } from './transport/endpoint-selector.js';
import { withRetry } from './transport/retry.js';
import { objectsToTables } from './decorators/object-mapper.js';
import { StreamWriter } from './write/stream-writer.js';
import { performUnaryWrite } from './write/unary.js';
/**
 * GreptimeDB ingest client. Thread-safe, reusable across async operations — internally
 * maintains a `ChannelPool` keyed by endpoint.
 */
export class Client {
    cfg;
    pool;
    logger;
    selector;
    _closed = false;
    constructor(cfg) {
        this.cfg = cfg;
        this.pool = new ChannelPool(cfg);
        this.logger = cfg.logger ?? NOOP_LOGGER;
        // Fall back to a stateless random selector for hand-written `ClientConfig` literals that
        // omit the (optional) field; `ConfigBuilder.build()` already supplies one.
        this.selector = cfg.endpointSelector ?? new RandomSelector();
    }
    /**
     * Maps a single endpoint-bound outcome to the selector's health hooks. Three-way, so a
     * client-side error (encode / validation / abort) — where the endpoint was never involved —
     * emits no signal and cannot spuriously reset or eject a peer:
     *   - success, or a `ServerError` (the endpoint answered, proving it is alive) → reportSuccess
     *   - an endpoint-level transport failure ({@link isEndpointFailure}) → reportFailure
     *   - anything else → neutral
     */
    endpointOutcomeHook(peer) {
        return (error) => {
            if (error === undefined || error instanceof ServerError) {
                this.selector.reportSuccess?.(peer);
            }
            else if (isEndpointFailure(error)) {
                this.selector.reportFailure?.(peer);
            }
        };
    }
    /**
     * Guard used by every public write/stream/bulk method. Calls made after `close()`
     * must fail deterministically — otherwise the channel pool would silently recreate
     * a channel and the call would "succeed" against a pool the caller asked to stop.
     */
    ensureOpen() {
        if (this._closed)
            throw new StateError('client is closed');
    }
    /** Shortcut that returns a `ConfigBuilder` seeded with a single endpoint. */
    static create(endpoint) {
        return ConfigBuilder.create(endpoint);
    }
    /**
     * Send one or more `Table`s in a single unary insert. Retries are applied per the
     * configured `RetryPolicy`. Rejects with an `IngesterError` subclass on failure.
     */
    async write(tables, opts) {
        this.ensureOpen();
        const list = Array.isArray(tables) ? tables : [tables];
        // Peers that already failed in this retry sequence. Fed to the selector so a single dead
        // endpoint can't be re-picked on every attempt and burn the whole retry budget.
        const failed = new Set();
        return withRetry(() => {
            this.ensureOpen();
            const peer = this.selector.select(this.cfg.endpoints, { exclude: failed });
            const report = this.endpointOutcomeHook(peer);
            const channel = this.pool.get(peer);
            return performUnaryWrite(channel, this.cfg, list, opts).then((res) => {
                report();
                return res;
            }, (err) => {
                failed.add(peer);
                report(err);
                throw err;
            });
        }, this.cfg.retry, opts?.signal, this.logger);
    }
    /**
     * Send decorator-annotated object instances. Instances are grouped by class into one
     * `Table` per distinct class, then sent in a single unary insert.
     */
    async writeObject(instances, opts) {
        this.ensureOpen();
        const tables = objectsToTables(instances);
        return this.write(tables, opts);
    }
    /**
     * Open a client-streaming writer (`HandleRequests`). Call `write(tables)` repeatedly,
     * then `finish()` to half-close and receive the aggregate `AffectedRows`.
     *
     * Streaming is not auto-retried. On a transport error the writer's session is dead;
     * rebuilding is simply calling `createStreamWriter()` again — the configured
     * `EndpointSelector` re-picks a peer, and a health-aware selector steers away from the
     * endpoint that just failed.
     */
    createStreamWriter(opts) {
        this.ensureOpen();
        const peer = this.selector.select(this.cfg.endpoints);
        const channel = this.pool.get(peer);
        return new StreamWriter(channel, this.cfg, opts, this.endpointOutcomeHook(peer));
    }
    /**
     * Release all channels and mark the client as terminal. Any subsequent write,
     * streaming, or bulk call throws `StateError`. Idempotent: a second `close()`
     * call is a no-op.
     */
    close() {
        if (this._closed)
            return Promise.resolve();
        this._closed = true;
        this.pool.close();
        return Promise.resolve();
    }
    isClosed() {
        return this._closed;
    }
}
//# sourceMappingURL=client.js.map