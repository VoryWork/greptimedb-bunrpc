// Pluggable endpoint selection for multi-endpoint failover.
//
// A selector turns the static `endpoints` list into one chosen "host:port" per call.
// Three built-ins ship here:
//   - RandomSelector       — stateless uniform pick (the default; preserves prior behavior)
//   - RoundRobinSelector   — stateless rotation via a monotonic counter
//   - OutlierDetectingSelector — wraps a base selector and ejects endpoints that produce
//                                consecutive endpoint-level transport failures (Envoy-style
//                                consecutive-failure ejection; fed by `isEndpointFailure`, never
//                                by server business errors)
//
// `SelectContext.exclude` lets a retry loop steer away from peers that already failed in the
// current attempt sequence so a single dead endpoint cannot burn the whole retry budget. It is
// best-effort: when every endpoint is excluded the selector falls open to the full set rather
// than failing, because a retry against the least-bad peer beats no retry at all.
//
// Health hooks (`reportSuccess` / `reportFailure`) are driven only by endpoint-level failures
// (see `isEndpointFailure`), never by server business errors — a healthy frontend must not be
// ejected for a datanode-side condition.
import { ConfigError } from '../errors.js';
function pick(pool, idx) {
    const ep = pool[idx];
    if (ep === undefined)
        throw new ConfigError('no endpoints available');
    return ep;
}
/**
 * Apply `exclude` as a best-effort filter: drop excluded peers, but fall open to the full list
 * when that would leave nothing to choose from.
 */
function applyExclude(endpoints, exclude) {
    if (exclude === undefined || exclude.size === 0)
        return endpoints;
    const kept = endpoints.filter((ep) => !exclude.has(ep));
    return kept.length > 0 ? kept : endpoints;
}
/** Uniform random pick. Stateless; the default selector. */
export class RandomSelector {
    select(endpoints, ctx) {
        const pool = applyExclude(endpoints, ctx?.exclude);
        return pick(pool, Math.floor(Math.random() * pool.length));
    }
}
/** Rotates through endpoints in order via a monotonic counter. */
export class RoundRobinSelector {
    counter = 0;
    select(endpoints, ctx) {
        const pool = applyExclude(endpoints, ctx?.exclude);
        const idx = this.counter % pool.length;
        this.counter = (this.counter + 1) % Number.MAX_SAFE_INTEGER;
        return pick(pool, idx);
    }
}
/**
 * Wraps a base selector and removes endpoints that have failed `consecutiveFailures` times in a
 * row from the candidate set for a back-off window. Health is fed by `reportSuccess` /
 * `reportFailure` from call outcomes. Ejection is time-based and re-admission is lazy (compared
 * against `now()` at select time, no timers). If every endpoint is ejected the selector falls
 * open to the full set so writes never hard-stall on transient cluster-wide failures.
 */
export class OutlierDetectingSelector {
    base;
    threshold;
    baseEjectionMs;
    maxEjectionMs;
    now;
    health = new Map();
    constructor(opts = {}) {
        this.base = opts.base ?? new RandomSelector();
        this.threshold = opts.consecutiveFailures ?? 5;
        this.baseEjectionMs = opts.baseEjectionMs ?? 30_000;
        this.maxEjectionMs = opts.maxEjectionMs ?? 300_000;
        this.now = opts.now ?? Date.now;
        if (!Number.isInteger(this.threshold) || this.threshold < 1) {
            throw new ConfigError(`consecutiveFailures must be a positive integer, got ${String(this.threshold)}`);
        }
        if (this.baseEjectionMs <= 0 || this.maxEjectionMs <= 0) {
            throw new ConfigError('ejection durations must be > 0');
        }
    }
    select(endpoints, ctx) {
        const now = this.now();
        const healthy = endpoints.filter((ep) => {
            const h = this.health.get(ep);
            return h === undefined || h.ejectedUntil <= now;
        });
        const candidates = healthy.length > 0 ? healthy : endpoints;
        return this.base.select(candidates, ctx);
    }
    reportSuccess(endpoint) {
        const h = this.health.get(endpoint);
        if (h !== undefined) {
            // A fresh success outweighs stale failures: clear the streak and re-admit immediately.
            // During an active ejection the endpoint is not selected, so a success can only arrive
            // via a fall-open window — exactly when we want to re-admit the one peer that works.
            h.consecutiveFailures = 0;
            h.ejectedUntil = 0;
        }
        this.base.reportSuccess?.(endpoint);
    }
    reportFailure(endpoint) {
        const h = this.health.get(endpoint) ?? {
            consecutiveFailures: 0,
            ejectedUntil: 0,
            ejectionCount: 0,
        };
        this.health.set(endpoint, h);
        h.consecutiveFailures++;
        const now = this.now();
        // Only (re)eject when not already ejected, so failures observed during a fall-open window
        // don't compound the back-off prematurely.
        if (h.consecutiveFailures >= this.threshold && h.ejectedUntil <= now) {
            const duration = Math.min(this.maxEjectionMs, this.baseEjectionMs * 2 ** h.ejectionCount);
            h.ejectedUntil = now + duration;
            h.ejectionCount++;
            h.consecutiveFailures = 0;
        }
        this.base.reportFailure?.(endpoint);
    }
}
/** Stateless uniform random selector (the default). */
export function randomSelector() {
    return new RandomSelector();
}
/** Stateless round-robin selector. */
export function roundRobinSelector() {
    return new RoundRobinSelector();
}
/** Health-aware selector with Envoy-style consecutive-failure outlier ejection. */
export function outlierDetectingSelector(opts) {
    return new OutlierDetectingSelector(opts);
}
//# sourceMappingURL=endpoint-selector.js.map