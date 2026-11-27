export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export interface Logger {
    log(level: LogLevel, msg: string, meta?: Record<string, unknown>): void;
}
export declare const NOOP_LOGGER: Logger;
export declare function consoleLogger(minLevel?: LogLevel): Logger;
//# sourceMappingURL=logger.d.ts.map