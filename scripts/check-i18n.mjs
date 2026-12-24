// Run with node scripts/check-i18n.mjs. Use Vite's normal JSON imports, no browser or network.
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const data = new Map([['save', 'untouched']]);
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
}});
const server = await createServer({
    configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, watch: null },
});
try {
    const load = variant => server.ssrLoadModule(`/src/i18n/display.js?check=${variant}`);
    const { language, setLanguage, translate, translateLog, translateLines, translateList } = await load('en');
    assert.equal(language.value, 'en');
    assert.equal(translate('clean stables', 'Clean Stables'), 'Clean Stables');
    setLanguage('ru');
    assert.equal(translate('clean stables'), 'Чистить конюшни');
    assert.equal(translate('Settings'), 'Настройки');
    assert.equal(translate('  gold '), '  Золото ');
    assert.equal(translate('missing-123', 'original-123'), 'original-123');
    assert.equal(translateLines(['gold', 'clean stables']), 'Золото\nЧистить конюшни');
    assert.equal(translateList('gold, missing-123'), 'Золото, missing-123');
    assert.equal(translateLog('gold', ['gold']), 'gold');
    assert.equal(translateLog('gold hits Test for 2.5 damage', ['gold']), 'gold наносит урон (2.5): Test');
    assert.equal((await load('reload')).language.value, 'ru');
    setLanguage('unsupported');
    assert.equal(language.value, 'ru');
    setLanguage('en');
    assert.equal(translate('clean stables'), 'clean stables');
    assert.deepEqual([...data], [['save', 'untouched'], ['arcanum.ui.language', 'en']]);
    Object.defineProperty(globalThis, 'localStorage', { get() { throw new Error('blocked'); } });
    const offline = await load('blocked');
    assert.equal(offline.language.value, 'en');
    offline.setLanguage('ru');
    assert.equal(offline.translate('Settings'), 'Настройки');
    console.log('OK: EN/RU, fallback, lists, logs, persistence, isolated/blocked storage');
} finally {
    await server.close();
}
