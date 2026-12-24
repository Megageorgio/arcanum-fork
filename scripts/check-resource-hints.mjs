import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { h } from 'vue';
import { renderToString } from 'vue/server-renderer';

const server = await createServer({
    configFile: false, appType: 'custom', optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, watch: null },
});
try {
    const { ResourceText, setHintsEnabled } = await server.ssrLoadModule('/src/visuals/resourceHints.js');
    const render = (text, props) => renderToString(h(ResourceText, { text, ...props }));
    const plain = html => html.replace(/<[^>]+>/g, '');
    const test = 'Восстановить 2,5 маны, +1 к выносливости; -3 золота/с.';
    const html = await render(test);
    assert.equal(plain(html), test);
    assert.equal(html.match(/resource-ink/g)?.length, 3);
    assert.doesNotMatch(html, /svg/);
    assert.doesNotMatch(await render('golden, manager, healthily, безмана, золотая'), /resource-ink/);
    assert.match(await render('<b>gold</b>'), /&lt;b&gt;/);
    for (const resource of ['gold','mana','hp','vigor','barrier','stamina','offlinetime','research','arcana']) {
        const block = await render(resource, { resource });
        assert.match(block, /<svg aria-hidden="true"/);
        assert.equal(plain(block), resource);
    }
    const cost = await render('Выносливость: -2/с', { label: 'Stamina' });
    assert.match(cost, /<\/span>: -2\/с/);
    assert.equal(plain(cost), 'Выносливость: -2/с');
    setHintsEnabled(false);
    assert.equal(plain(await render(test)), test);
    assert.doesNotMatch(await render('gold', { resource: 'gold' }), /resource-ink|svg/);
    console.log('OK: 9 resources, Russian inflection, boundaries, escaping, numbers, toggle');
} finally { await server.close(); }
