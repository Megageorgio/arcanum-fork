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
    const card = page.locator('.item-popup');
    const pinned = page.locator('.item-popup.pinned');
    const selected = ['.statbar .name', '.rsrc .item-name', '.category-label', '.top-bar button',
        '.menu-item', '.groupTitle > span:first-child', '.settings label', '.log-view .checks label', '.main-tasks .div-hs', '.player-view .section-header', '.player-view .slotpick strong',
        '.settings .menu-content button', '.log-view .top-span > button', '.quickbar .info-text', '.quickbar .open-help', '.quickbar .toggle-bar',
        '.item-popup .item-name', '.item-popup .info-sect', '.item-actions .label', '.item-actions .favourite',
        '.res-strip .cell-name', '.res-strip .note', '.res-strip .group-name', '.res-strip .row-name', '.res-strip .row-amount small'];
    // The lang attribute changes before the labels do. Wait until their text and places stay the same for several frames.
    const settle = async () => {
        const state = await page.evaluateHandle(() => ({ last: '', same: 0 }));
        await page.waitForFunction(({ state, selected }) => {
            const now = JSON.stringify([...document.querySelectorAll(selected.join(', '))].map(el => {
                const { x, y, width, height } = el.getBoundingClientRect();
                return [el.innerText, x, y, width, height];
            }));
            state.same = now === state.last ? state.same + 1 : 0;
            state.last = now;
            return state.same >= 5;
        }, { state, selected }, { polling: 'raf', timeout: 10000 });
        await state.dispose();
    };
    // A language can change the height of the top bar, and the list of resources then moves under a still pointer
    // and opens a description. The corner of the top bar never moves and has no description.
    const parkPointer = async () => {
        await page.mouse.move(0, 0);
        // A pinned card ignores the pointer and must stay.
        if (await pinned.count() === 0) await card.waitFor({ state: 'hidden' });
    };
    const select = page.locator('select.language');
    const language = async value => {
        await select.selectOption(value);
        await page.locator(`html[lang="${value}"]`).waitFor();
        await settle();
    };
    // innerText, not textContent: it includes the English CSS text-transform.
    const read = () => page.evaluate(selected => {
        const groups = {};
        for (const selector of selected) {
            groups[selector] = [...document.querySelectorAll(selector)]
                .filter(el => el.getClientRects().length > 0).map(el => el.innerText.trim());
        }
        return groups;
    }, selected);
    async function compare() {
        await parkPointer();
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

    // Inspecting pins the description of a task and does not use the task.
    const inspect = page.locator('.inspect-btn');
    const task = page.locator('.main-tasks [data-key="cleanstables"]');
    const gold = page.locator('.rsrc[data-key="gold"] .num-align');
    // The pointer rests on plain text, so that no other description opens once the card is closed.
    const closeCard = async () => {
        await page.locator('.top-bar .vers').hover();
        await page.keyboard.press('Escape');
        await card.waitFor({ state: 'hidden' });
        assert.equal(await pinned.count(), 0);
        assert.equal(await inspect.getAttribute('aria-pressed'), 'false');
    };
    assert.equal(await gold.innerText(), '0/5');
    assert.equal(await inspect.getAttribute('aria-label'), 'Осмотр');
    await inspect.click();
    await pinned.waitFor();
    assert.equal(await inspect.getAttribute('aria-pressed'), 'true');
    assert.match(await card.innerText(), /Выберите что угодно на экране, чтобы увидеть описание\./);
    await task.click();
    await card.locator('.item-actions').waitFor();
    const described = await compare();
    assert.equal(described['.item-popup .item-name'][0], 'Чистить конюшни');
    assert.deepEqual(described['.item-actions .label'], ['Поместить в быструю ячейку']);
    assert.deepEqual(described['.item-actions .favourite'], ['Добавить в избранное']);
    assert.equal(await card.getAttribute('aria-label'), 'Описание');
    assert.equal(await gold.innerText(), '0/5');
    await closeCard();
    // The same card, pinned from the keyboard.
    await task.hover();
    await card.locator('.item-name').first().waitFor();
    await page.keyboard.press('i');
    await pinned.locator('.item-actions').waitFor();
    await closeCard();

    await page.locator('.menu-item > span').filter({hasText: 'Персонаж'}).first().click();
    await page.locator('.player-view').waitFor();
    assert.ok((await compare())['.player-view .slotpick strong'].length >= 3);
    await page.locator('.top-bar .link-bar button').click();
    await page.locator('.settings label').first().waitFor();
    assert.ok((await compare())['.settings label'].length >= 5);
    await page.locator('.settings .buttons .close').click();
    await page.locator('.settings').waitFor({ state: 'detached' });
    await page.locator('.menu-item > span').first().click();
    await task.waitFor();

    // A narrow screen: the strip on top, the list of all resources and a resource picked from it.
    await page.setViewportSize({ width: 390, height: 844 });
    const strip = page.locator('.res-strip');
    const toggle = strip.locator('.toggle');
    const list = strip.locator('.all');
    await toggle.waitFor();
    assert.equal(await toggle.getAttribute('aria-label'), 'Все ресурсы');
    assert.equal(await list.count(), 0);
    await toggle.click();
    await list.waitFor();
    const narrow = await compare();
    assert.deepEqual(narrow['.res-strip .cell-name'].slice(0, 3), ['Здоровье', 'Выносливость', 'Бодрость']);
    assert.deepEqual(narrow['.res-strip .note'], ['Показано сверху: 0/4']);
    assert.ok(narrow['.res-strip .row-name'].includes('Золото'));
    assert.ok(narrow['.res-strip .row-amount small'].includes('Полно'));
    assert.match(narrow['.quickbar .open-help'][0], /^Быстрые ячейки пусты/);
    await list.getByLabel('Показано сверху: Золото', { exact: true }).check();
    const cell = strip.locator('.cell').filter({ hasText: 'Золото' });
    await cell.waitFor();
    await page.keyboard.press('Escape');
    await list.waitFor({ state: 'detached' });
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');

    // One normal press gives 2.5 gold, shown as 2. If inspecting had used the task, this would show 5.
    assert.equal(await gold.innerText(), '0/5');
    await task.click();
    await gold.filter({ hasNotText: '0/5' }).waitFor();
    assert.equal(await gold.innerText(), '2/5');
    assert.match(await cell.innerText(), /2$/);

    // Hiding the bar of quick slots: empty and filled, on all sizes, after a reload.
    const toggleBar = page.locator('.quickbar .toggle-bar');
    const slots = page.locator('.quickbar .quickslot');
    const height = selector => page.locator(selector).evaluate(el => el.getBoundingClientRect().height);
    const hideBar = async () => {
        assert.equal(await toggleBar.getAttribute('aria-expanded'), 'true');
        assert.equal(await toggleBar.getAttribute('aria-label'), 'Скрыть быстрые ячейки');
        const [bar, main] = [await height('.quickbar'), await height('.game-main')];
        await toggleBar.click();
        await page.locator('.quickbar .toggle-bar[aria-expanded="false"]').waitFor();
        assert.equal(await toggleBar.innerText(), 'Показать быстрые ячейки');
        assert.equal(await page.locator('.quickbar button').count(), 1);
        const freed = bar - await height('.quickbar');
        assert.ok(freed > 0, `the bar takes less height: ${freed}`);
        assert.ok(await height('.game-main') - main >= freed - 1, 'the game gets this height');
    };
    // From the keyboard. The button stays the same element and keeps the focus.
    const showBar = async () => {
        await toggleBar.focus();
        await page.keyboard.press('Enter');
        await page.locator('.quickbar .toggle-bar[aria-expanded="true"]').waitFor();
        assert.ok(await toggleBar.evaluate(el => el === document.activeElement));
    };
    const fits = async size => {
        const wide = await page.evaluate(() => ['html', '.full', '.quickbar'].map(s => document.querySelector(s))
            .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className || el.tagName));
        assert.deepEqual(wide, [], `horizontal scroll: ${size}`);
        const box = await toggleBar.boundingBox();
        assert.ok(box.x >= 0 && box.x + box.width <= page.viewportSize().width + 1, `button on the screen: ${size}`);
        if (page.viewportSize().width <= 800) assert.ok(box.width >= 44 && box.height >= 44, `touch target: ${size}`);
    };
    const everySize = async () => {
        for (const [width, tall] of [[390, 844], [1024, 768], [1440, 900]]) {
            await page.setViewportSize({ width, height: tall });
            for (const scale of ['', '130%']) {
                await page.evaluate(s => { document.documentElement.style.fontSize = s; }, scale);
                for (const lang of ['en', 'ru']) {
                    await language(lang);
                    await fits(`${width} ${scale} ${lang}`);
                }
                await hideBar();
                for (const lang of ['en', 'ru']) {
                    await language(lang);
                    await fits(`${width} ${scale} ${lang}, hidden`);
                }
                await showBar();
            }
        }
        await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    };
    await everySize();
    assert.match((await compare())['.quickbar .info-text'][0], /Shift \+ цифру/);
    await hideBar();
    await compare();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await toggleBar.waitFor();
    assert.equal(await toggleBar.getAttribute('aria-expanded'), 'false', 'remembered');
    // The open tab is stored only together with other settings, so the character tab may open again.
    await page.locator('.menu-item > span').first().click();
    await task.waitFor();
    await inspect.click();
    await pinned.waitFor();
    await showBar(); // also while inspecting
    await task.click();
    await card.locator('.item-actions .slots button').nth(2).click();
    await closeCard();
    assert.equal(await slots.count(), 10);
    const filled = await slots.nth(2).innerText();
    assert.match(filled, /\p{L}/u);
    const owned = await gold.innerText();
    await everySize();
    assert.equal(await slots.nth(2).innerText(), filled);
    assert.equal(await gold.innerText(), owned, 'hiding uses nothing');

    // Hiding the bar also ends the mode in which taps clear slots.
    await page.setViewportSize({ width: 390, height: 844 });
    const clearMode = page.locator('.quickbar .clear-mode');
    await clearMode.click();
    assert.equal(await clearMode.getAttribute('aria-pressed'), 'true');
    await hideBar();
    await showBar();
    assert.equal(await clearMode.getAttribute('aria-pressed'), 'false');
    await hideBar();
    await page.locator('.top-bar .load-opts button').first().click();
    await page.waitForFunction(() => Object.keys(localStorage).some(k => k.includes('chars/') && localStorage[k].includes('[null,null,"cleanstables"')));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await toggleBar.waitFor();
    assert.equal(await toggleBar.getAttribute('aria-expanded'), 'false');
    await showBar();
    assert.equal(await slots.nth(2).innerText(), filled, 'the slot is still there after a reload');
    assert.deepEqual(errors, []);
    console.log('OK: inspecting without use, pinned card, resource strip and list, hiding the bar of quick slots');
} finally {
    await browser?.close();
    await new Promise(resolve => server.httpServer.close(resolve));
}
