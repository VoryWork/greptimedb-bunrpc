/** Decoded `GreptimeResponse`. */
export interface GreptimeResponseMessage {
    /** `header.status.status_code`; 0 means success. */
    readonly statusCode: number;
    /** `header.status.err_msg`; empty when the server reported success. */
    readonly errorMessage: string;
    /** `affected_rows.value`; null when the response carried no affected-rows message. */
    readonly affectedRows: number | null;
}
/**
 * Decode a `greptime.v1.GreptimeResponse`.
 *
 * Layout (verified against the generated descriptors of `@greptime/ingester` 0.3.0):
 *   GreptimeResponse { header = 1 (ResponseHeader{ status = 1 (Status{ status_code = 1, err_msg = 2 }) }),
 *                      affected_rows = 2 (AffectedRows{ value = 1 }) }
 */
export declare function decodeGreptimeResponse(bytes: Uint8Array): GreptimeResponseMessage;
//# sourceMappingURL=response.d.ts.map