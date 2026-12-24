// Pre-deploy check for the production bundle. GitHub's ubuntu-latest has Google Chrome.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const server = await preview({ preview: { host: '127.0.0.1', port: 4193, strictPort: true, open: false } });
let browser;
try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.route('https://**', route => route.abort());
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.goto('http://127.0.0.1:4193/arcanum-fork/', { waitUntil: 'domcontentloaded' });
    const select = page.locator('select.language');
    const language = async value => {
        await select.selectOption(value);
        await page.locator(`html[lang="${value}"]`).waitFor();
    };
    // innerText, not textContent: it includes the English CSS text-transform.
    const read = () => page.evaluate(() => {
        const selected = ['.statbar .name', '.rsrc .item-name', '.category-label', '.top-bar button',
            '.menu-item', '.groupTitle > span:first-child', '.settings label', '.log-view .checks label', '.main-tasks .div-hs', '.player-view .section-header', '.player-view .slotpick strong'];
        const groups = {};
        for (const selector of selected) {
            groups[selector] = [...document.querySelectorAll(selector)]
                .filter(el => el.getClientRects().length > 0).map(el => el.innerText.trim());
        }
        return groups;
    });
    async function compare() {
        await language('en');
        const en = await read();
        await language('ru');
        const ru = await read();
        let count = 0;
        for (const key of Object.keys(en)) {
            assert.equal(ru[key].length, en[key].length, `Label count: ${key}`);
            for (const [i, source] of en[key].entries()) {
                const target = ru[key][i];
                const a = source.match(/\p{L}/u)?.[0];
                const b = target.match(/\p{L}/u)?.[0];
                if (!a || !b) continue;
                assert.equal(a === a.toUpperCase(), b === b.toUpperCase(), `${key}: ${source} → ${target}`);
                count++;
            }
        }
        console.log(`EN/RU initial case: ${count} visible labels matched`);
        return ru;
    }
    await page.locator('.statbar[data-key="hp"] .name').waitFor();
    const ru = await compare();
    assert.deepEqual(ru['.statbar .name'].slice(0, 3), ['Здоровье', 'Выносливость', 'Бодрость']);
    assert.ok(ru['.rsrc .item-name'].includes('Золото'));
    await page.locator('.menu-item > span').filter({hasText: 'Персонаж'}).first().click();
    await page.locator('.player-view').waitFor();
    assert.ok((await compare())['.player-view .slotpick strong'].length >= 3);
    await page.locator('.top-bar .link-bar button').click();
    await page.locator('.settings label').first().waitFor();
    assert.ok((await compare())['.settings label'].length >= 5);
    assert.deepEqual(errors, []);
} finally {
    await browser?.close();
    await new Promise(resolve => server.httpServer.close(resolve));
}
