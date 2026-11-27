// StreamWriter: client-streaming `HandleRequests`. Each `write(tables)` flushes one
// GreptimeRequest message containing RowInsertRequests. `finish()` half-closes and awaits
// the server's single aggregate `AffectedRows` response.
import { status } from '@grpc/grpc-js';
import { buildHintsMetadata, buildRequestHeader, encodeRequestHeader } from '../auth.js';
import { loadEncoder } from '../encoder/arena.js';
import { ServerError, StateError, TransportError } from '../errors.js';
import { decodeGreptimeResponse } from '../proto/response.js';
import { HandleRequestsMethod } from '../transport/grpc-services.js';
import { clientStreamingCall } from '../transport/promise-adapter.js';
import { encodeTables } from './encode.js';
export class StreamWriter {
    endpoint;
    call;
    cfg;
    onSettle;
    settled = false;
    state = 'open';
    constructor(channel, cfg, opts, onSettle) {
        this.cfg = cfg;
        this.endpoint = channel.endpoint;
        this.onSettle = onSettle;
        this.call = clientStreamingCall(channel.unwrap(), HandleRequestsMethod, {
            metadata: buildHintsMetadata(opts?.hints),
            deadlineMs: opts?.timeoutMs ?? cfg.timeoutMs,
            ...(opts?.signal !== undefined && { signal: opts.signal }),
        });
    }
    /**
     * Report this session's terminal outcome to the endpoint selector exactly once. A transport
     * error ejects the endpoint from a health-aware selector; success or a server business error
     * does not. Caller-initiated `cancel()` does not settle — it is not an endpoint verdict.
     */
    settle(error) {
        if (this.settled)
            return;
        this.settled = true;
        this.onSettle?.(error);
    }
    /** Enqueue one or more Tables. Rejects if the stream is already half-closed or errored. */
    async write(tables) {
        if (this.state !== 'open') {
            throw new StateError(`cannot write to stream in state "${this.state}"`);
        }
        const list = Array.isArray(tables) ? tables : [tables];
        // The wasm module is a per-process singleton; awaiting the cached promise is microseconds.
        const encoder = await loadEncoder(this.cfg.wasmPath);
        const headerBytes = encodeRequestHeader(buildRequestHeader(this.cfg));
        const request = encodeTables(encoder, headerBytes, list);
        try {
            await this.call.write(request);
        }
        catch (err) {
            this.state = 'errored';
            this.settle(err);
            throw err;
        }
    }
    /** Half-close the stream and await the server's final `AffectedRows`. */
    async finish() {
        if (this.state === 'closed') {
            throw new StateError('stream already closed');
        }
        if (this.state !== 'open' && this.state !== 'halfClosed') {
            throw new StateError(`cannot finish stream in state "${this.state}"`);
        }
        this.state = 'halfClosed';
        let responseBytes;
        try {
            responseBytes = await this.call.finish();
        }
        catch (err) {
            this.state = 'errored';
            this.settle(err);
            throw err;
        }
        this.state = 'closed';
        const response = decodeGreptimeResponse(responseBytes);
        if (response.statusCode !== 0) {
            const message = response.errorMessage.length > 0 ? response.errorMessage : `server returned status ${response.statusCode}`;
            // Server business error: the endpoint answered, so it is healthy — settle as success.
            const err = new ServerError(message, response.statusCode);
            this.settle(err);
            throw err;
        }
        if (response.affectedRows === null) {
            const err = new TransportError('HandleRequests returned empty response', status.UNKNOWN);
            this.settle(err);
            throw err;
        }
        this.settle();
        return { value: response.affectedRows };
    }
    /** Cancel the underlying call. Safe to call multiple times. */
    cancel(reason) {
        if (this.state === 'closed' || this.state === 'errored')
            return;
        this.state = 'errored';
        this.cancelInternal(reason);
    }
    cancelInternal(reason) {
        this.call.cancel(reason);
    }
}
//# sourceMappingURL=stream-writer.js.map