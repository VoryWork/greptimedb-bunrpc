import { Client as GrpcClient } from '@grpc/grpc-js';
import type { ClientConfig } from '../config.js';
/** A connected @grpc/grpc-js Client keyed to a single endpoint. */
export declare class Channel {
    readonly endpoint: string;
    private readonly client;
    constructor(endpoint: string, cfg: ClientConfig);
    unwrap(): GrpcClient;
    close(): void;
}
/** Connection pool keyed by "host:port". Terminal after `close()`. */
export declare class ChannelPool {
    private readonly cfg;
    private readonly channels;
    private _closed;
    constructor(cfg: ClientConfig);
    get(endpoint: string): Channel;
    /** Idempotent. After the first call, `get()` throws StateError. */
    close(): void;
    isClosed(): boolean;
}
//# sourceMappingURL=channel.d.ts.map