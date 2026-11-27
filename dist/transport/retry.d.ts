import type { RetryPolicy } from '../config.js';
import { type Logger } from '../internal/logger.js';
/**
 * Run `fn` with retry. Retries iff `isRetriable(err, policy.mode)` returns true and attempts
 * remain. Each retry waits `computeBackoffMs(policy, attempt)`. Respects AbortSignal.
 */
export declare function withRetry<T>(fn: (attempt: number) => Promise<T>, policy: RetryPolicy, signal?: AbortSignal, logger?: Logger): Promise<T>;
//# sourceMappingURL=retry.d.ts.map