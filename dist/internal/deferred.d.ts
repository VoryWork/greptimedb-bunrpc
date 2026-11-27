export interface Deferred<T> {
    readonly promise: Promise<T>;
    resolve(value: T): void;
    reject(err: unknown): void;
}
export declare function createDeferred<T>(): Deferred<T>;
//# sourceMappingURL=deferred.d.ts.map