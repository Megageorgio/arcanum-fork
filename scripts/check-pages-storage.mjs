import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({
    base: '/arcanum-fork/', configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, watch: null },
});
try {
    const other = new Map([['hall', 'original'], ['chars/1', 'original'], ['settings//1/', 'original'], ['theme', 'dark']]);
    const keys = new Map(other);
    const storage = {
        get length() { return keys.size; }, key: i => [...keys.keys()][i],
        getItem: k => keys.get(k), setItem: (k, v) => keys.set(k, v), removeItem: k => keys.delete(k),
    };
    globalThis.window = { localStorage: storage };
    const { Persist } = await server.ssrLoadModule('/src/modules/persist/persist.js');
    const { useLocalStorage } = await server.ssrLoadModule('/src/modules/persist/persistLocal.js');
    const db = useLocalStorage(Persist);
    assert.equal(db.charLoc('1'), 'arcanum-ru:chars/1');
    db.saveHall('{}', 'hall');
    db.saveChar('{}', '1');
    Persist.saveSettings('{}', '1');
    assert.equal(keys.size, other.size + 3);
    db.clearAll();
    assert.deepEqual(keys, other);
    console.log('OK: reset leaves other Pages projects untouched');
} finally {
    await server.close();
}
