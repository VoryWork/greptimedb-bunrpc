// Unary write path: build a `GreptimeRequest`, send it through `Handle`, unpack affected rows.

import { status } from '@grpc/grpc-js'

import { buildHintsMetadata, buildRequestHeader, encodeRequestHeader } from '../auth.js'
import type { ClientConfig } from '../config.js'
import { loadEncoder } from '../encoder/arena.js'
import { ServerError, TransportError } from '../errors.js'
import { decodeGreptimeResponse } from '../proto/response.js'
import type { Table } from '../table/table.js'
import type { Channel } from '../transport/channel.js'
import { HandleMethod } from '../transport/grpc-services.js'
import { unaryCall } from '../transport/promise-adapter.js'
import type { AffectedRows } from './affected-rows.js'
import { encodeTables } from './encode.js'

export interface WriteOptions {
  readonly signal?: AbortSignal
  readonly timeoutMs?: number
  readonly hints?: Record<string, string>
}

/** Turn a decoded server response into `AffectedRows`, or throw the matching error. */
function extractAffected(response: ReturnType<typeof decodeGreptimeResponse>): AffectedRows {
  if (response.statusCode !== 0) {
    const message =
      response.errorMessage.length > 0 ? response.errorMessage : `server returned status ${response.statusCode}`
    throw new ServerError(message, response.statusCode)
  }
  if (response.affectedRows === null) {
    throw new TransportError('Handle returned empty response', status.UNKNOWN)
  }
  return { value: response.affectedRows }
}

export async function performUnaryWrite(
  channel: Channel,
  cfg: ClientConfig,
  tables: readonly Table[],
  opts: WriteOptions | undefined,
): Promise<AffectedRows> {
  // The encoder module is loaded once per process; awaiting a cached promise costs a microtask.
  const encoder = await loadEncoder(cfg.wasmPath)
  const headerBytes = encodeRequestHeader(buildRequestHeader(cfg))
  const request = encodeTables(encoder, headerBytes, tables)

  const response = await unaryCall(channel.unwrap(), HandleMethod, request, {
    metadata: buildHintsMetadata(opts?.hints),
    deadlineMs: opts?.timeoutMs ?? cfg.timeoutMs,
    ...(opts?.signal !== undefined && { signal: opts.signal }),
  })
  return extractAffected(decodeGreptimeResponse(response))
}
