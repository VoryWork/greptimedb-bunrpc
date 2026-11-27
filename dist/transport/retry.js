import { AbortedError, isRetriable } from '../errors.js';
import { NOOP_LOGGER } from '../internal/logger.js';
function sleep(ms, signal) {
    return new Promise((resolve, reject) => {
        // Use a const holder so eslint `prefer-const` is satisfied while the timer can
        // still be both observed by the abort listener and cleared from cleanup.
        const state = {};
        const cleanup = () => {
            signal?.removeEventListener('abort', onAbort);
            if (state.timer !== undefined)
                clearTimeout(state.timer);
        };
        const onAbort = () => {
            cleanup();
            reject(new AbortedError('aborted during retry sleep'));
        };
        if (signal?.aborted === true) {
            reject(new AbortedError('aborted before retry sleep'));
            return;
        }
        signal?.addEventListener('abort', onAbort, { once: true });
        state.timer = setTimeout(() => {
            cleanup();
            resolve();
        }, ms);
    });
}
function computeBackoffMs(policy, attempt) {
    const base = Math.min(policy.maxBackoffMs, policy.initialBackoffMs * policy.backoffMultiplier ** attempt);
    if (policy.jitter === 'full')
        return Math.random() * base;
    return base;
}
/**
 * Run `fn` with retry. Retries iff `isRetriable(err, policy.mode)` returns true and attempts
 * remain. Each retry waits `computeBackoffMs(policy, attempt)`. Respects AbortSignal.
 */
export async function withRetry(fn, policy, signal, logger = NOOP_LOGGER) {
    let lastErr;
    for (let attempt = 0; attempt < policy.maxAttempts; attempt++) {
        if (signal?.aborted === true)
            throw new AbortedError('aborted before attempt');
        try {
            return await fn(attempt);
        }
        catch (err) {
            lastErr = err;
            if (attempt === policy.maxAttempts - 1) {
                logger.log('debug', 'withRetry stopping after maxAttempts', {
                    attempt: attempt + 1,
                    maxAttempts: policy.maxAttempts,
                    errorKind: err?.kind ?? 'unknown',
                });
                break;
            }
            if (!isRetriable(err, policy.mode)) {
                logger.log('debug', 'withRetry stopping on non-retriable error', {
                    attempt: attempt + 1,
                    maxAttempts: policy.maxAttempts,
                    errorKind: err?.kind ?? 'unknown',
                    mode: policy.mode,
                });
                break;
            }
            const backoff = computeBackoffMs(policy, attempt);
            logger.log('debug', 'withRetry scheduling retry', {
                attempt: attempt + 1,
                maxAttempts: policy.maxAttempts,
                backoffMs: Math.round(backoff),
                errorKind: err?.kind ?? 'unknown',
            });
            await sleep(backoff, signal);
        }
    }
    throw lastErr;
}
//# sourceMappingURL=retry.js.map