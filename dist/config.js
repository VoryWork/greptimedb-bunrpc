import { ConfigError } from './errors.js';
import { RandomSelector } from './transport/endpoint-selector.js';
import { VERSION } from './version.js';
export const DEFAULT_RETRY_POLICY = {
    maxAttempts: 3,
    initialBackoffMs: 100,
    maxBackoffMs: 5_000,
    backoffMultiplier: 2,
    jitter: 'full',
    mode: 'aggressive',
};
const DEFAULT_MAX_MESSAGE_SIZE = 128 * 1024 * 1024;
export class ConfigBuilder {
    _endpoints = [];
    _database = 'public';
    _auth;
    _tls;
    _timeoutMs = 60_000;
    _keepAlive = { timeMs: 30_000, timeoutMs: 10_000 };
    _maxReceiveMessageSize = DEFAULT_MAX_MESSAGE_SIZE;
    _maxSendMessageSize = DEFAULT_MAX_MESSAGE_SIZE;
    _grpcCompression = 'none';
    _userAgent = `greptime-ingester-ts/${VERSION}`;
    _logger;
    _retry = DEFAULT_RETRY_POLICY;
    _endpointSelector;
    /** Create a configuration builder with a single endpoint. */
    static create(endpoint) {
        return new ConfigBuilder().withEndpoints(endpoint);
    }
    /** Create a configuration builder with one or more endpoints. */
    static createWithEndpoints(...endpoints) {
        return new ConfigBuilder().withEndpoints(...endpoints);
    }
    withEndpoints(...endpoints) {
        this._endpoints = [...this._endpoints, ...endpoints];
        return this;
    }
    withDatabase(db) {
        this._database = db;
        return this;
    }
    withBasicAuth(username, password) {
        this._auth = { kind: 'basic', username, password };
        return this;
    }
    withTls(tls) {
        this._tls = tls;
        return this;
    }
    withTimeout(ms) {
        this._timeoutMs = ms;
        return this;
    }
    withKeepAlive(timeMs, timeoutMs) {
        this._keepAlive = { timeMs, timeoutMs };
        return this;
    }
    withMaxMessageSize(receiveBytes, sendBytes = receiveBytes) {
        this._maxReceiveMessageSize = receiveBytes;
        this._maxSendMessageSize = sendBytes;
        return this;
    }
    withGrpcCompression(c) {
        this._grpcCompression = c;
        return this;
    }
    withUserAgent(ua) {
        this._userAgent = ua;
        return this;
    }
    withLogger(l) {
        this._logger = l;
        return this;
    }
    withRetry(retry) {
        this._retry = { ...this._retry, ...retry };
        return this;
    }
    /**
     * Set the endpoint selection strategy (default {@link RandomSelector}). Use
     * `roundRobinSelector()` for even rotation or `outlierDetectingSelector()` for health-aware
     * ejection. A stateful selector instance must not be shared across `ConfigBuilder`s with
     * different endpoint sets.
     */
    withEndpointSelector(selector) {
        this._endpointSelector = selector;
        return this;
    }
    build() {
        if (this._endpoints.length === 0) {
            throw new ConfigError('at least one endpoint is required');
        }
        for (const ep of this._endpoints) {
            if (!ep.includes(':')) {
                throw new ConfigError(`endpoint "${ep}" must be in host:port form`);
            }
        }
        if (this._database.length === 0) {
            throw new ConfigError('database name must not be empty');
        }
        if (this._timeoutMs <= 0) {
            throw new ConfigError('timeoutMs must be > 0');
        }
        const built = {
            endpoints: Object.freeze([...this._endpoints]),
            database: this._database,
            timeoutMs: this._timeoutMs,
            keepAlive: this._keepAlive,
            maxReceiveMessageSize: this._maxReceiveMessageSize,
            maxSendMessageSize: this._maxSendMessageSize,
            grpcCompression: this._grpcCompression,
            userAgent: this._userAgent,
            retry: this._retry,
            endpointSelector: this._endpointSelector ?? new RandomSelector(),
            ...(this._auth !== undefined && { auth: this._auth }),
            ...(this._tls !== undefined && { tls: this._tls }),
            ...(this._logger !== undefined && { logger: this._logger }),
        };
        return built;
    }
}
//# sourceMappingURL=config.js.map