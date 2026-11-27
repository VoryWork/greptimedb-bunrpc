export interface SelectContext {
    /** Peers already tried and failed in the current retry sequence; avoid them if possible. */
    readonly exclude?: ReadonlySet<string>;
}
/**
 * Reports the outcome of a single endpoint-bound session (a stream or bulk writer). Invoked at
 * most once at the terminal transition: with the error on failure, or with no argument on
 * success. The Client maps this to `reportSuccess` / `reportFailure` via `isEndpointFailure`, so
 * only genuine transport failures eject an endpoint — server business errors do not.
 */
export type EndpointOutcomeHook = (error?: unknown) => void;
/**
 * Picks one endpoint per call. Implementations must tolerate a non-empty `endpoints` list and
 * honor `ctx.exclude` on a best-effort basis. The optional health hooks are no-ops for the
 * stateless built-ins; a stateful selector uses them to learn which peers are unhealthy.
 */
export interface EndpointSelector {
    select(endpoints: readonly string[], ctx?: SelectContext): string;
    reportSuccess?(endpoint: string): void;
    reportFailure?(endpoint: string): void;
}
/** Uniform random pick. Stateless; the default selector. */
export declare class RandomSelector implements EndpointSelector {
    select(endpoints: readonly string[], ctx?: SelectContext): string;
}
/** Rotates through endpoints in order via a monotonic counter. */
export declare class RoundRobinSelector implements EndpointSelector {
    private counter;
    select(endpoints: readonly string[], ctx?: SelectContext): string;
}
export interface OutlierDetectionOptions {
    /** Base selector that chooses among the currently-healthy peers. Default: RandomSelector. */
    readonly base?: EndpointSelector;
    /** Consecutive failures before an endpoint is ejected. Default: 5. */
    readonly consecutiveFailures?: number;
    /** First ejection duration; doubles on each re-ejection up to `maxEjectionMs`. Default: 30s. */
    readonly baseEjectionMs?: number;
    /** Ceiling for a single ejection duration. Default: 300s. */
    readonly maxEjectionMs?: number;
    /** Injectable clock for tests. Default: `Date.now`. */
    readonly now?: () => number;
}
/**
 * Wraps a base selector and removes endpoints that have failed `consecutiveFailures` times in a
 * row from the candidate set for a back-off window. Health is fed by `reportSuccess` /
 * `reportFailure` from call outcomes. Ejection is time-based and re-admission is lazy (compared
 * against `now()` at select time, no timers). If every endpoint is ejected the selector falls
 * open to the full set so writes never hard-stall on transient cluster-wide failures.
 */
export declare class OutlierDetectingSelector implements EndpointSelector {
    private readonly base;
    private readonly threshold;
    private readonly baseEjectionMs;
    private readonly maxEjectionMs;
    private readonly now;
    private readonly health;
    constructor(opts?: OutlierDetectionOptions);
    select(endpoints: readonly string[], ctx?: SelectContext): string;
    reportSuccess(endpoint: string): void;
    reportFailure(endpoint: string): void;
}
/** Stateless uniform random selector (the default). */
export declare function randomSelector(): EndpointSelector;
/** Stateless round-robin selector. */
export declare function roundRobinSelector(): EndpointSelector;
/** Health-aware selector with Envoy-style consecutive-failure outlier ejection. */
export declare function outlierDetectingSelector(opts?: OutlierDetectionOptions): EndpointSelector;
//# sourceMappingURL=endpoint-selector.d.ts.map