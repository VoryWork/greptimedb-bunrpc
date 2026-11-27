import type { MethodDefinition } from '@grpc/grpc-js';
/** A request/response pair of raw protobuf byte buffers. */
export type ByteMessage = Uint8Array;
/** `Handle` — one request, one response (unary write). */
export declare const HandleMethod: MethodDefinition<ByteMessage, ByteMessage>;
/** `HandleRequests` — client streaming write; one response after the client half-closes. */
export declare const HandleRequestsMethod: MethodDefinition<ByteMessage, ByteMessage>;
//# sourceMappingURL=grpc-services.d.ts.map