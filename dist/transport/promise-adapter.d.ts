import { type Client as GrpcClient, type Metadata, type MethodDefinition } from '@grpc/grpc-js';
export interface CallOptions {
    readonly metadata: Metadata;
    readonly deadlineMs?: number;
    readonly signal?: AbortSignal;
}
/** Unary RPC wrapper. Resolves with the response or rejects with a TransportError/TimeoutError. */
export declare function unaryCall<Req, Res>(client: GrpcClient, method: MethodDefinition<Req, Res>, request: Req, opts: CallOptions): Promise<Res>;
/** Handle for a client-streaming call (`HandleRequests`). */
export interface ClientStreamingCall<Req, Res> {
    write(req: Req): Promise<void>;
    finish(): Promise<Res>;
    cancel(reason?: unknown): void;
}
export declare function clientStreamingCall<Req, Res>(client: GrpcClient, method: MethodDefinition<Req, Res>, opts: CallOptions): ClientStreamingCall<Req, Res>;
/** Handle for a bidi-streaming call (`DoPut`). Responses delivered as AsyncIterable. */
export interface BidiStreamingCall<Req, Res> {
    write(req: Req): Promise<void>;
    end(): void;
    responses(): AsyncIterable<Res>;
    cancel(reason?: unknown): void;
}
export declare function bidiStreamingCall<Req, Res>(client: GrpcClient, method: MethodDefinition<Req, Res>, opts: CallOptions): BidiStreamingCall<Req, Res>;
//# sourceMappingURL=promise-adapter.d.ts.map