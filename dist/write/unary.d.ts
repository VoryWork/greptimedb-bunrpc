import type { ClientConfig } from '../config.js';
import type { Table } from '../table/table.js';
import type { Channel } from '../transport/channel.js';
import type { AffectedRows } from './affected-rows.js';
export interface WriteOptions {
    readonly signal?: AbortSignal;
    readonly timeoutMs?: number;
    readonly hints?: Record<string, string>;
}
export declare function performUnaryWrite(channel: Channel, cfg: ClientConfig, tables: readonly Table[], opts: WriteOptions | undefined): Promise<AffectedRows>;
//# sourceMappingURL=unary.d.ts.map