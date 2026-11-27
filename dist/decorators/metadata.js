// Per-class metadata for the decorator-driven object mapper.
//
// Stage-3 decorators (TS 5, no experimentalDecorators) don't emit type metadata, so type
// info has to be passed explicitly via decorator arguments. We store it in a module-level
// WeakMap keyed by the class constructor. `addInitializer` fires per-instance; the
// `_registered` Set on each metadata object dedups across instances.
const REGISTRY = new WeakMap();
export function getOrCreate(ctor) {
    let m = REGISTRY.get(ctor);
    if (m === undefined) {
        m = { columns: [], _registered: new Set() };
        REGISTRY.set(ctor, m);
    }
    return m;
}
export function getMetadata(ctor) {
    return REGISTRY.get(ctor);
}
export function registerColumn(ctor, column) {
    const m = getOrCreate(ctor);
    if (m._registered.has(column.fieldName))
        return;
    m._registered.add(column.fieldName);
    m.columns.push(column);
}
//# sourceMappingURL=metadata.js.map