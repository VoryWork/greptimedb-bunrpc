// Promise + AsyncIterable adapters over @grpc/grpc-js callback/stream APIs.
// Keep this file boring — it's the single place where we translate grpc-js shapes into
// the rest of the SDK's async contract.
import { status, } from '@grpc/grpc-js';
import { AbortedError, TimeoutError, TransportError } from '../errors.js';
function toDeadline(deadlineMs) {
    if (deadlineMs === undefined)
        return undefined;
    return new Date(Date.now() + deadlineMs);
}
function toTransportError(err) {
    if (err.code === status.DEADLINE_EXCEEDED)
        return new TimeoutError(err.message, err);
    return new TransportError(err.message, err.code, err);
}
/**
 * grpc-js streams emit errors typed as `Error`, but in practice the runtime object
 * carries the same `code`/`details`/`metadata` shape as `ServiceError`. Probe before
 * casting so we preserve the real status code (UNAVAILABLE, RESOURCE_EXHAUSTED, ...)
 * instead of flattening to UNKNOWN.
 */
function streamErrorToTransport(err) {
    const maybe = err;
    if (typeof maybe.code === 'number')
        return toTransportError(maybe);
    return new TransportError(err.message, status.UNKNOWN, err);
}
/**
 * Promise-shaped wrapper around `Writable.write(chunk, cb)` that honors backpressure:
 * resolves only after the per-chunk callback fires AND, if the call signaled buffer
 * pressure, after the next 'drain' event. This is the canonical Node stream contract;
 * the previous "attach a noop drain listener" implementation looked correct but did
 * not actually slow the producer.
 */
function writeWithBackpressure(call, req) {
    return new Promise((resolve, reject) => {
        let cbDone = false;
        let drainDone = true;
        let settled = false;
        let drainHandler;
        let errorHandler;
        let closeHandler;
        const detachDrain = () => {
            if (drainHandler !== undefined) {
                call.removeListener('drain', drainHandler);
                drainHandler = undefined;
            }
        };
        const detachTerminal = () => {
            if (errorHandler !== undefined) {
                call.removeListener('error', errorHandler);
                errorHandler = undefined;
            }
            if (closeHandler !== undefined) {
                call.removeListener('close', closeHandler);
                closeHandler = undefined;
            }
        };
        const settleReject = (err) => {
            if (settled)
                return;
            settled = true;
            detachDrain();
            detachTerminal();
            reject(streamErrorToTransport(err));
        };
        const tryResolve = () => {
            if (settled || !cbDone || !drainDone)
                return;
            settled = true;
            detachDrain();
            detachTerminal();
            resolve();
        };
        errorHandler = (err) => {
            settleReject(err);
        };
        closeHandler = () => {
            settleReject(new Error('stream closed before write completed'));
        };
        call.once('error', errorHandler);
        call.once('close', closeHandler);
        const ok = call.write(req, (err) => {
            if (settled)
                return;
            if (err) {
                settleReject(err);
                return;
            }
            cbDone = true;
            tryResolve();
        });
        if (!ok) {
            drainDone = false;
            drainHandler = () => {
                if (settled)
                    return;
                drainHandler = undefined;
                drainDone = true;
                tryResolve();
            };
            call.once('drain', drainHandler);
        }
    });
}
/** Unary RPC wrapper. Resolves with the response or rejects with a TransportError/TimeoutError. */
export function unaryCall(client, method, request, opts) {
    return new Promise((resolve, reject) => {
        if (opts.signal?.aborted === true) {
            reject(new AbortedError('call aborted before dispatch'));
            return;
        }
        const signal = opts.signal;
        let onAbort;
        const detach = () => {
            if (signal !== undefined && onAbort !== undefined) {
                signal.removeEventListener('abort', onAbort);
            }
        };
        const deadline = toDeadline(opts.deadlineMs);
        const call = client.makeUnaryRequest(method.path, method.requestSerialize, method.responseDeserialize, request, opts.metadata, deadline !== undefined ? { deadline } : {}, (err, res) => {
            detach();
            if (err) {
                reject(toTransportError(err));
                return;
            }
            if (res === undefined) {
                reject(new TransportError('unary call resolved with no response', status.UNKNOWN));
                return;
            }
            resolve(res);
        });
        if (signal !== undefined) {
            onAbort = () => {
                call.cancel();
                reject(new AbortedError('call aborted'));
            };
            signal.addEventListener('abort', onAbort, { once: true });
        }
    });
}
export function clientStreamingCall(client, method, opts) {
    const deadline = toDeadline(opts.deadlineMs);
    const signal = opts.signal;
    let finishResolve;
    let finishReject;
    const finalPromise = new Promise((res, rej) => {
        finishResolve = res;
        finishReject = rej;
    });
    // Pre-abort: if the signal already fired, fail the call before ever opening the
    // socket-level RPC. Matches `unaryCall`'s contract.
    if (signal?.aborted === true) {
        finishReject(new AbortedError('call aborted before dispatch'));
        finalPromise.catch(() => {
            /* swallow unobserved rejection */
        });
        return {
            write: () => Promise.reject(new AbortedError('call aborted before dispatch')),
            finish: () => finalPromise,
            cancel: () => {
                /* already aborted */
            },
        };
    }
    // Attach a no-op rejection handler so `finalPromise` is never "unhandled" if the
    // caller cancels and then never invokes `finish()`. Callers that DO await `finish()`
    // still observe the original rejection unchanged.
    finalPromise.catch(() => {
        /* swallow unobserved rejection */
    });
    let onAbort;
    const detach = () => {
        if (signal !== undefined && onAbort !== undefined) {
            signal.removeEventListener('abort', onAbort);
        }
    };
    const call = client.makeClientStreamRequest(method.path, method.requestSerialize, method.responseDeserialize, opts.metadata, deadline !== undefined ? { deadline } : {}, (err, res) => {
        detach();
        if (err) {
            finishReject(toTransportError(err));
            return;
        }
        if (res === undefined) {
            finishReject(new TransportError('client-streaming call ended with no response', status.UNKNOWN));
            return;
        }
        finishResolve(res);
    });
    if (signal !== undefined) {
        onAbort = () => {
            call.cancel();
            finishReject(new AbortedError('call aborted'));
        };
        signal.addEventListener('abort', onAbort, { once: true });
    }
    let finished = false;
    return {
        write: (req) => writeWithBackpressure(call, req),
        finish() {
            // `call.end()` is idempotent in grpc-js but we still guard so finish()
            // can be called multiple times safely — callers get the same terminal
            // promise each time.
            if (!finished) {
                finished = true;
                call.end();
            }
            return finalPromise;
        },
        cancel(_reason) {
            detach();
            call.cancel();
        },
    };
}
export function bidiStreamingCall(client, method, opts) {
    const deadline = toDeadline(opts.deadlineMs);
    const signal = opts.signal;
    // Pre-abort: short-circuit before opening the gRPC call so already-cancelled signals
    // don't trigger a wasted round-trip. Match unary semantics.
    if (signal?.aborted === true) {
        const aborted = new AbortedError('call aborted before dispatch');
        return {
            write: () => Promise.reject(aborted),
            end: () => {
                /* nothing to do */
            },
            responses: () => ({
                [Symbol.asyncIterator]: () => ({
                    next: () => Promise.reject(aborted),
                }),
            }),
            cancel: () => {
                /* already aborted */
            },
        };
    }
    const call = client.makeBidiStreamRequest(method.path, method.requestSerialize, method.responseDeserialize, opts.metadata, deadline !== undefined ? { deadline } : {});
    let onAbort;
    const detachAbort = () => {
        if (signal !== undefined && onAbort !== undefined) {
            signal.removeEventListener('abort', onAbort);
            onAbort = undefined;
        }
    };
    if (signal !== undefined) {
        onAbort = () => {
            call.cancel();
        };
        signal.addEventListener('abort', onAbort, { once: true });
    }
    // Buffer incoming responses so `responses()` is a plain AsyncIterable consumers can
    // loop over without worrying about event-emitter semantics.
    const buffer = [];
    const pullers = [];
    let ended = false;
    let streamErr;
    call.on('data', (res) => {
        const p = pullers.shift();
        if (p !== undefined)
            p.resolve({ value: res, done: false });
        else
            buffer.push(res);
    });
    call.on('error', (err) => {
        detachAbort();
        streamErr = streamErrorToTransport(err);
        const waiters = pullers.splice(0);
        for (const p of waiters)
            p.reject(streamErr);
    });
    call.on('end', () => {
        detachAbort();
        ended = true;
        const waiters = pullers.splice(0);
        for (const p of waiters)
            p.resolve({ value: undefined, done: true });
    });
    const responses = () => ({
        [Symbol.asyncIterator]() {
            return {
                next() {
                    if (buffer.length > 0) {
                        const v = buffer.shift();
                        return Promise.resolve({ value: v, done: false });
                    }
                    if (streamErr !== undefined) {
                        return Promise.reject(streamErr instanceof Error
                            ? streamErr
                            : new TransportError('bidi stream errored', status.UNKNOWN));
                    }
                    if (ended)
                        return Promise.resolve({ value: undefined, done: true });
                    return new Promise((resolve, reject) => {
                        pullers.push({ resolve, reject });
                    });
                },
                // Honor `for await`'s early-exit contract: cancelling the underlying call when
                // the consumer breaks out of the loop prevents leaking gRPC resources.
                return() {
                    detachAbort();
                    call.cancel();
                    return Promise.resolve({ value: undefined, done: true });
                },
            };
        },
    });
    return {
        write: (req) => writeWithBackpressure(call, req),
        end() {
            call.end();
        },
        responses,
        cancel(_reason) {
            detachAbort();
            call.cancel();
        },
    };
}
//# sourceMappingURL=promise-adapter.js.map