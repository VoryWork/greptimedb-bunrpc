// gRPC method definitions for the GreptimeDB write service.
//
// Upstream wires protobuf codegen into grpc-js's `MethodDefinition` (`toBinary`/`fromBinary` on
// every call). Here the request is *already* serialized by the wasm encoder, so the serializer
// is a pass-through: the "message" moving through grpc-js is the finished byte buffer. The
// response is likewise kept as raw bytes and decoded by `src/proto/response.ts`, which only
// needs three fields and tolerates unknown ones.
//
// Consequence worth knowing: a gRPC message here is exactly the bytes on the wire, so
// compression/interceptors that assume generated message types do not apply. Deliverability of
// those bytes is still grpc-js's job (framing, deadlines, metadata, retries).

import type { MethodDefinition } from '@grpc/grpc-js'

/** A request/response pair of raw protobuf byte buffers. */
export type ByteMessage = Uint8Array

function toBuffer(bytes: ByteMessage): Buffer {
  return Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
}

function toBytes(buffer: Uint8Array): ByteMessage {
  return new Uint8Array(buffer)
}

/** `Handle` — one request, one response (unary write). */
export const HandleMethod: MethodDefinition<ByteMessage, ByteMessage> = {
  path: '/greptime.v1.GreptimeDatabase/Handle',
  requestStream: false,
  responseStream: false,
  requestSerialize: toBuffer,
  requestDeserialize: toBytes,
  responseSerialize: toBuffer,
  responseDeserialize: toBytes,
}

/** `HandleRequests` — client streaming write; one response after the client half-closes. */
export const HandleRequestsMethod: MethodDefinition<ByteMessage, ByteMessage> = {
  path: '/greptime.v1.GreptimeDatabase/HandleRequests',
  requestStream: true,
  responseStream: false,
  requestSerialize: toBuffer,
  requestDeserialize: toBytes,
  responseSerialize: toBuffer,
  responseDeserialize: toBytes,
}
