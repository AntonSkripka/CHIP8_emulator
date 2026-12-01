export function loadBundledStandardLibrary() {
    const sources = import.meta.glob('./stdlib/*.chip', {
        query: '?raw',
        import: 'default',
        eager: true
    });
    return new Map(
        Object.entries(sources).map(([path, source]) => [path.split('/').at(-1), source])
    );
}
