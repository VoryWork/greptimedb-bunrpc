import type { ClientConfig } from '../config.js';
import type { Table } from '../table/table.js';
import type { Channel } from '../transport/channel.js';
import type { EndpointOutcomeHook } from '../transport/endpoint-selector.js';
import type { AffectedRows } from './affected-rows.js';
export interface StreamOptions {
    readonly signal?: AbortSignal;
    readonly timeoutMs?: number;
    readonly hints?: Record<string, string>;
}
export declare class StreamWriter {
    readonly endpoint: string;
    private readonly call;
    private readonly cfg;
    private readonly onSettle;
    private settled;
    private state;
    constructor(channel: Channel, cfg: ClientConfig, opts: StreamOptions | undefined, onSettle?: EndpointOutcomeHook);
    /**
     * Report this session's terminal outcome to the endpoint selector exactly once. A transport
     * error ejects the endpoint from a health-aware selector; success or a server business error
     * does not. Caller-initiated `cancel()` does not settle — it is not an endpoint verdict.
     */
    private settle;
    /** Enqueue one or more Tables. Rejects if the stream is already half-closed or errored. */
    write(tables: Table | readonly Table[]): Promise<void>;
    /** Half-close the stream and await the server's final `AffectedRows`. */
    finish(): Promise<AffectedRows>;
    /** Cancel the underlying call. Safe to call multiple times. */
    cancel(reason?: unknown): void;
    private cancelInternal;
}
//# sourceMappingURL=stream-writer.d.ts.map