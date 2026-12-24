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

    // The game adds this to strings in src/util/util.js, which cannot be loaded without the game.
    String.prototype.toTitleCase ??= function () { return this.trim().toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase()); };
    // Composite labels. labels.js shares the plain display.js instance.
    const ui = await server.ssrLoadModule('/src/i18n/display.js');
    const { SEP, OWN, ARROW, plainPath, translatePath, translateValue, describeItem, describeAffected, describeTarget, describeStatTarget, describeCure } = await server.ssrLoadModule('/src/i18n/labels.js');
    const path = (...parts) => parts.join(SEP);
    const item = (parts, value, extra = {}) => {
        const name = plainPath(path(...parts));
        return { name, path: path(...parts), toString: () => value === null ? name : `${name}: ${value}`, ...extra };
    };
    const body = [['Head', 1, 'Голова'], ['Hands', 1, 'Кисти рук'], ['Back', 1, 'Спина'], ['Waist', 1, 'Пояс'], ['Amulet', 3, 'Амулет'],
        ['Trinket', 1, 'Безделушка'], ['Ring', 4, 'Кольцо'], ['Chest', 1, 'Грудь'], ['Shins', 1, 'Голени'], ['Feet', 1, 'Ступни']];
    // [parts, value, expected RU, extra fields]
    const labels = [
        ...body.map(([slot, n, ru]) => [['Max', slot], n, `${ru} (макс.): ${n}`]),
        [['graveyard', ARROW, 'Max', 'Lost Souls'], -15, `Кладбище ${ARROW} Потерянные души (макс.): -15`],
        [['Fire', 'Rate'], '+30%', 'Огонь (скорость): +30%'],
        [['gold'], '-200 & -99.9%', 'Золото: -200 & -99.9%'],
        [['gold'], '-4 ~ -10', 'Золото: -4 ~ -10'],
        [['stamina'], '1.5/s', 'Выносливость: 1.5/с', { isRate: true }],
        [['Fire', 'Summon', 'Max', '0'], 3, 'Огонь (призыв 0, макс.): 3'],
        [[OWN + 'Gold', 'defense'], '-10%', 'Gold — Защита: -10%'],
        [['missing-123', 'Rate'], 2, 'Missing-123 (скорость): 2'],
        [['gold'], null, 'Золото'],
        [['gold'], '1 per 10 amount (rounded down) up to 30 (resulting in 3)', 'Золото: 1 за каждые 10 ед. (с округлением вниз), но не более чем за 30 ед. (итого 3)'],
        [['gold'], '2.5 at 3 slowly increasing to 5 total at 10', 'Золото: 2.5 при 3, далее до 5 при 10 (рост ускоряется)'],
    ];
    const numbers = text => text.match(/[+-]?\d+(?:\.\d+)?%?/g) ?? [];
    for (const [parts, value, expected, extra] of labels) {
        const it = item(parts, value, extra);
        const before = JSON.stringify(it);
        ui.setLanguage('en');
        const en = describeItem(it);
        assert.equal(en, it.toString(), 'English is shown as is');
        ui.setLanguage('ru');
        const ru = describeItem(it);
        assert.equal(ru, expected);
        assert.deepEqual(numbers(ru), numbers(en), `numbers, signs and order: ${en}`);
        ui.setLanguage('en');
        assert.equal(describeItem(it), en, 'switching back restores the label');
        assert.equal(JSON.stringify(it), before, 'the item is not changed');
    }

    const phrases = () => [
        describeTarget('enemyleader'), describeCure(undefined, 'X'), describeCure(999, 'X'), describeCure(1, 'X'), describeCure(3, 'X'),
        describeAffected({ names: 'X', many: false, strict: true, all: false, afflicted: true }),
        ...[[true, true], [true, false], [false, true], [false, false]].map(([all, afflicted]) => describeAffected({ names: 'X, Y', many: true, strict: false, all, afflicted })),
        describeStatTarget({ stat: 'X', highest: false, percentage: true }), translateValue('text without numbers'),
    ];
    const english = phrases();
    assert.deepEqual(english.slice(1, 5), ['Cures up to ♾️ instances of X', 'Cures up to ♾️ instances of X', 'Cures up to 1 instance of X', 'Cures up to 3 instances of X']);
    // The same wording as before labels.js was introduced.
    assert.deepEqual(english.slice(5, 10), [
        ', only targeting those affected by X', ', prioritizing those affected by all of X, Y', ', prioritizing those not affected by any of X, Y',
        ', prioritizing those affected by any of X, Y', ', prioritizing those not affected by at least one of X, Y',
    ]);
    ui.setLanguage('ru');
    assert.deepEqual(phrases(), [
        'предводитель противников', 'Снимает эффекты (не более ♾️): X', 'Снимает эффекты (не более ♾️): X', 'Снимает эффекты (не более 1): X', 'Снимает эффекты (не более 3): X',
        ', только с эффектом: X', ', в первую очередь с эффектом (все сразу): X, Y', ', в первую очередь без эффекта (любой из): X, Y',
        ', в первую очередь с эффектом (любой из): X, Y', ', в первую очередь без эффекта (хотя бы один из): X, Y',
        ', наименьший показатель: X (в процентах)', 'text without numbers',
    ]);

    // The case follows the shown English name, symbols before a name are kept.
    assert.equal(ui.translate('dark bolt'), 'стрела тьмы');
    assert.equal(ui.translate('dark bolt', 'Dark Bolt'), 'Стрела тьмы');
    assert.equal(ui.translate('Dark Bolt'), 'Стрела тьмы');
    assert.equal(ui.translateItemName('dark bolt', 'Dark Bolt'), 'Стрела тьмы');
    assert.equal(ui.translate('⭐gold'), '⭐Золото');
    assert.equal(ui.translate(' Left', 'Left'), ' осталось');
    for (const key of ['life', 'barrier', 'Stamina', 'vigor']) assert.match(ui.translate(key), /^\p{Lu}/u, `vitals: ${key}`);
    assert.equal(ui.translateList('Physical, Piercing, missing-123'), 'Физический урон, Колющий удар, missing-123');

    // Log lines: numbers stay, names typed by the player are never translated.
    const log = [
        ['Gold Casts dark bolt', 'Gold применяет: стрела тьмы'],
        ['Gold Steals 2.5 Life', 'Gold похищает здоровье: 2.5'],
        ['Gold had a close call.', 'Gold: на волосок от гибели.'],
        ['missing-123 Dodges Gold', 'Уклонение (missing-123): Gold'],
        ['missing-123 Encountered', 'Встреча: missing-123'],
        ['Something Is quite unusual here', 'Something Is quite unusual here'],
    ];
    for (const [en, ru] of log) assert.equal(ui.translateLog(en, ['Gold']), ru);
    ui.setLanguage('en');
    for (const [en] of log) assert.equal(ui.translateLog(en, ['Gold']), en);
    assert.deepEqual(phrases(), english);
    console.log('OK: EN/RU, fallback, lists, logs, persistence, isolated/blocked storage, composite labels, names, numbers');
} finally {
    await server.close();
}
