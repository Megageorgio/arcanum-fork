// Run with node scripts/check-safeguards.mjs. Checks loading of save files, sale of a list and comparison of items
// with the real game code and data. No browser or network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import vue from '@vitejs/plugin-vue';
import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';

const root = path.resolve(import.meta.dirname, '..');
const src = dir => path.join(root, 'src', dir);

const storage = new Map();
let storageWorks = true;
globalThis.localStorage = {
    get length() { return storage.size; },
    key: i => [...storage.keys()][i] ?? null,
    getItem: k => storage.get(k) ?? null,
    setItem(k, v) { if (!storageWorks) throw new Error('storage is full'); storage.set(k, String(v)); },
    removeItem: k => storage.delete(k),
};
const classList = { add() {}, remove() {} };
globalThis.document = { body: { classList }, documentElement: { style: {} }, addEventListener() {}, removeEventListener() {}, createElement: () => ({ click() {} }) };
globalThis.window = {
    localStorage: globalThis.localStorage, indexedDB: { open: () => ({}) }, addEventListener() {}, removeEventListener() {},
    getComputedStyle: () => ({ fontSize: '16px' }),
    fetch: async url => ({ status: 200, json: async () => JSON.parse(fs.readFileSync(path.join(root, url), 'utf8')) }),
};

// index.js starts the page. Here its options are only taken from it.
const takeApp = {
    name: 'take-app', enforce: 'pre',
    transform(code, id) {
        if (!id.replaceAll('\\', '/').endsWith('/src/index.js')) return null;
        assert.ok(code.includes('import { createApp, h } from "vue";'));
        return code.replace('createApp, h', 'h') + ';function createApp(app) { globalThis.takenApp = app; return { mixin() {}, mount() {} }; }';
    },
};
// Templates are compiled the same way as for the browser.
const browserVue = vue();
const { transform } = browserVue;
browserVue.transform = function (code, id, options) {
    return (transform.handler ?? transform).call(this, code, id, { ...options, ssr: false });
};
const server = await createServer({
    root, configFile: false, appType: 'custom', logLevel: 'error', plugins: [takeApp, browserVue],
    optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null },
    resolve: { alias: { modules: src('modules'), config: src('config'), data: path.join(root, 'data'), ui: src('ui'), remote: src('remote'), '@': src('') } },
    define: { __DEBUG: false, __CHEATS: false, __DIST: false, __CLOUD: false, __VERSION: '"check"' },
});
const quiet = ['log', 'warn', 'error', 'dir'];
const real = Object.fromEntries(quiet.map(k => [k, console[k]]));
const copy = v => JSON.parse(JSON.stringify(v));
const until = async (test, what) => {
    for (let i = 0; i < 2000; i++) {
        if (test()) return;
        await new Promise(done => setTimeout(done, 5));
    }
    assert.fail(`timeout: ${what}`);
};

try {
    for (const k of quiet) console[k] = () => {}; // the game logs a lot while loading.
    const load = file => server.ssrLoadModule(file);
    await load('/src/index.js');
    const Game = (await load('/src/game.js')).default;
    const Events = (await load('/src/events.js')).default;
    const Profile = (await load('/src/modules/profile.js')).default;
    const globalMixin = (await load('/src/globalMixin.js')).default;
    const File = await load('/src/ui/safeguards/saveFile.js');
    const Import = await load('/src/ui/safeguards/saveImport.js');
    const { SaveImport } = Import;

    // --- the page without its elements
    const { methods, data, created } = globalThis.takenApp;
    const page = { ...globalMixin.methods, ...data() };
    for (const k in methods) page[k] = methods[k].bind(page);
    let running = false;
    Events.listen('pause', () => { running = false; });
    Events.listen('unpause', () => { running = Game.loaded; });
    created.call(page);
    await page.ready;
    assert.ok(Game.loaded && running, 'the game starts');

    const render = async (file, props) => {
        const app = createSSRApp({ render: () => h(file, props) });
        app.mixin(globalMixin);
        const context = {};
        const html = await renderToString(app, context);
        return html + Object.values(context.teleports ?? {}).join('');
    };
    const file = (content, name = 'save.json') => ({ name, text: async () => (typeof content === 'string' ? content : JSON.stringify(content)) });
    const stored = () => JSON.stringify([...storage].sort());

    // --- reading of files
    const HTML = '<img src=x onerror=alert(1)>';
    Game.state.player.name = HTML;
    Game.state.getData('level').value = 7;
    const wizard = copy(Game.state);
    wizard.pid = 'p_other';
    let res = File.readSave(JSON.stringify(wizard));
    assert.equal(res.type, File.WIZARD);
    assert.equal(res.info.name, HTML);
    assert.equal(res.info.level, 7);
    const text = JSON.stringify(wizard);
    assert.equal(JSON.stringify(res.data), text, 'reading changes nothing');
    assert.equal(File.readSave(text.slice(0, text.length / 2)).error, File.NOT_JSON);
    assert.equal(File.readSave('').error, File.NOT_JSON);
    for (const bad of [null, 5, 'hall', [], {}, { items: {} }, { items: [1] }, { items: null, pid: 'a' }, { name: 'x' }, { items: { gold: 5 } },
        { version: 1, items: { garbage: 123 } }, { pid: 'p', items: { level: 5 } }, { pid: 'p', items: { player: {} } }, { pid: 'p', items: { player: 'Ann' } }])
        assert.equal(File.readSave(JSON.stringify(bad)).error, File.NOT_SAVE, JSON.stringify(bad));
    assert.equal(File.readSave(JSON.stringify({ items: { player: { name: 'Old', hid: 'h1' }, level: { val: 3 } } })).info.level, 3);
    assert.equal(File.readSave(JSON.stringify({ pid: 'p', items: { player: { name: 'Ann' } } })).info.level, null);

    const char = (pid, name, level) => ({ ...copy(wizard), pid, name, items: { ...copy(wizard.items), player: { ...copy(wizard.items.player), name }, level: { ...copy(wizard.items.level), val: level } } });
    const hallSave = () => ({
        type: 'hall',
        hall: { ...copy(Profile.hall), name: 'Tower', curId: 'p_b', chars: [{ name: 'Ann', pid: 'p_a', level: 4 }, null, { name: 'Bob', pid: 'p_b', level: 9 }, { name: 'Lost', pid: 'p_c', level: 2 }] },
        chars: [char('p_a', 'Ann', 4), char('p_b', 'Bob', 9)],
    });
    res = File.readSave(JSON.stringify(hallSave()));
    assert.equal(res.type, File.HALL);
    assert.deepEqual(res.info.wizards, [
        { name: 'Ann', level: 4, current: false, missing: false },
        { name: 'Bob', level: 9, current: true, missing: false },
        { name: 'Lost', level: 2, current: false, missing: true },
    ]);
    const badHalls = [
        s => { delete s.hall; }, s => { s.hall = []; }, s => { s.hall.chars = {}; }, s => { s.hall.chars[0] = 'Ann'; }, s => { s.hall.items = 5; },
        s => { delete s.chars; }, s => { s.chars = []; }, s => { s.chars[1] = 'x'; }, s => { delete s.chars[1].items; }, s => { delete s.chars[0].pid; s.chars[0].items = { gold: 1 }; },
        s => { s.chars[0].items = { garbage: 123 }; }, s => { delete s.chars[0].pid; },
        // the current wizard is not in the list, or has no save.
        s => { s.hall.curId = 'p_gone'; }, s => { s.hall.curId = 'p_c'; }, s => { s.chars.pop(); }, s => { s.chars[1] = null; },
        s => { s.hall.active = 1; }, s => { s.hall.active = 3; }, s => { s.hall.active = 8; }, s => { s.hall.active = 'length'; },
        s => { s.hall.curId = null; s.hall.chars.reverse(); }, s => { s.hall.active = 0; delete s.hall.curId; s.hall.chars[0] = null; },
        // wizards which the preview would not show.
        s => { s.hall.chars = []; }, s => { s.hall.chars = [null, null]; }, s => { s.hall.chars[0] = null; }, s => { s.hall.chars[0].pid = 'p_x'; },
        s => { s.hall.chars[0].name = ''; }, s => { s.chars.push(char('p_d', 'Dan', 1)); },
        // different wizards with one id.
        s => { s.chars.push(char('p_a', 'Another Ann', 4)); }, s => { s.chars.unshift(char('p_b', 'Bob', 1)); }, s => { s.chars[0].pid = 'p_b'; },
        s => { s.hall.chars[0].pid = s.chars[0].pid = 5; s.hall.chars[2].pid = s.chars[1].pid = s.hall.curId = '5'; },
    ];
    for (const change of badHalls) {
        const save = hallSave();
        change(save);
        assert.equal(File.readSave(JSON.stringify(save)).error, File.BAD_HALL, String(change));
    }

    // files which only look unusual. The last value is what is shown: name, level, * for the current one, ? for a missing one.
    const old = (s, active) => {
        delete s.hall.curId;
        s.hall.active = active;
        for (const c of s.hall.chars) if (c) { c.hid = c.pid.replace('p_', 'h_'); delete c.pid; }
        for (const c of s.chars) { c.items.player.hid = c.pid.replace('p_', 'h_'); delete c.pid; delete c.version; }
    };
    const goodHalls = [
        ['old file', s => old(s, 2), 'Ann 4, Bob 9*, Lost 2?', 'Bob'],
        ['old file, first slot', s => old(s, 0), 'Ann 4*, Bob 9, Lost 2?', 'Ann'],
        ['old file, no slot', s => { old(s); s.hall.curId = null; }, 'Ann 4*, Bob 9, Lost 2?', 'Ann'],
        ['number of the slot with ids', s => { s.hall.active = 2; delete s.hall.curId; }, 'Ann 4, Bob 9*, Lost 2?', 'Bob'],
        ['empty slots', s => { s.hall.chars[1] = {}; s.hall.chars.push({ level: 0 }, null); }, 'Ann 4, Bob 9*, Lost 2?', 'Bob'],
        ['marked missing wizard', s => { s.chars.push(null); }, 'Ann 4, Bob 9*, Lost 2?', 'Bob'],
        ['slot without an id', s => { delete s.hall.chars[3].pid; }, 'Ann 4, Bob 9*, Lost 2?', 'Bob'],
        ['old labels', s => { Object.assign(s.hall.chars[0], { name: 'Young Ann', level: 1 }); Object.assign(s.hall.chars[2], { name: 'Young Bob', level: 0 }); }, 'Ann 4, Bob 9*, Lost 2?', 'Bob'],
        ['only labels', s => { delete s.chars[0].items.level; delete s.chars[0].items.player.name; delete s.chars[0].name; }, 'Ann 4, Bob 9*, Lost 2?', 'Bob'],
        ['one wizard in two slots', s => { s.hall.chars[1] = { ...s.hall.chars[2], name: 'Copy' }; s.chars.push(copy(s.chars[1])); }, 'Ann 4, Bob 9*, Bob 9, Lost 2?', 'Bob'],
        ['no items', s => { delete s.hall.items; }, 'Ann 4, Bob 9*, Lost 2?', 'Bob'],
        ['null items', s => { s.hall.items = null; }, 'Ann 4, Bob 9*, Lost 2?', 'Bob'],
        ['nothing bought', s => { s.hall.items = {}; }, 'Ann 4, Bob 9*, Lost 2?', 'Bob'],
    ];
    const shown = info => info.wizards.map(it => `${it.name} ${it.level}${it.current ? '*' : ''}${it.missing ? '?' : ''}`).join(', ');
    for (const [what, change, wizards] of goodHalls) {
        const save = hallSave();
        change(save);
        res = File.readSave(JSON.stringify(save));
        assert.equal(res.error, undefined, what);
        assert.equal(shown(res.info), wizards, what);
        assert.deepEqual(res.data.chars, copy(save.chars), `${what}: wizards don't change`);
    }

    // --- nothing changes before the player agrees
    const before = { state: Game.state, key: page.renderKey, storage: stored() };
    const untouched = () => {
        assert.equal(Game.state, before.state);
        assert.equal(page.renderKey, before.key);
        assert.equal(stored(), before.storage);
        assert.ok(running, 'the game is not paused');
    };
    page.loadFile([]);
    page.loadFile(undefined);
    assert.equal(SaveImport.stage, null);
    page.loadFile([file(wizard)]);
    await until(() => SaveImport.stage === Import.READY, 'preview');
    untouched();
    const Dialog = (await load('/src/ui/safeguards/importDialog.vue')).default;
    let html = await render(Dialog);
    assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;') && !html.includes('<img'), 'names are text');
    Import.cancelImport();
    assert.equal(SaveImport.stage, null);
    await page.loadConfirmed();
    untouched();
    page.loadFile([file('{"items":')]);
    await until(() => SaveImport.stage === Import.ERROR, 'refusal');
    assert.equal(SaveImport.error, File.NOT_JSON);
    await page.loadConfirmed();
    untouched();
    page.loadFile([{ name: 'folder', text: async () => { throw new Error('unreadable'); } }]);
    await until(() => SaveImport.error === File.UNREADABLE, 'unreadable file');
    untouched();
    for (const [content, error] of [
        [{ version: 1, items: { garbage: 123 } }, File.NOT_SAVE],
        [{ ...hallSave(), hall: { ...hallSave().hall, curId: 'p_gone' } }, File.BAD_HALL],
        [{ ...hallSave(), hall: { ...hallSave().hall, chars: [] } }, File.BAD_HALL],
        [{ ...hallSave(), chars: [...hallSave().chars, char('p_a', 'Another Ann', 1)] }, File.BAD_HALL],
    ]) {
        page.loadFile([file(content)]);
        await until(() => SaveImport.stage !== Import.READING, 'incomplete file');
        assert.equal(SaveImport.error, error);
        await page.loadConfirmed();
        untouched();
    }
    Import.cancelImport();

    // two files: the last one wins, no matter which is read first.
    let finish;
    page.loadFile([{ name: 'slow', text: () => new Promise(done => { finish = done; }) }]);
    page.loadFile([file(char('p_fast', 'Fast', 1), 'fast')]);
    await until(() => SaveImport.stage === Import.READY, 'second file');
    finish(text);
    await new Promise(done => setTimeout(done, 20));
    assert.equal(SaveImport.file, 'fast');
    assert.equal(SaveImport.info.name, 'Fast');
    // cancelled while the file is read.
    page.loadFile([{ name: 'slow', text: () => new Promise(done => { finish = done; }) }]);
    Import.cancelImport();
    finish(text);
    await new Promise(done => setTimeout(done, 20));
    assert.equal(SaveImport.stage, null);
    untouched();

    // --- wizard
    const oldPid = Game.state.pid;
    page.loadFile([file(char('p_new', 'New', 3))]);
    await until(() => SaveImport.stage === Import.READY, 'preview');
    const loads = [page.loadConfirmed(), page.loadConfirmed()];
    page.loadFile([file(wizard)]);
    Import.cancelImport();
    assert.equal(SaveImport.stage, Import.APPLYING, 'loading cannot be interrupted');
    const key = page.renderKey;
    await Promise.all(loads);
    assert.equal(SaveImport.stage, null);
    assert.equal(page.renderKey, key + 1, 'the file is loaded once');
    assert.equal(Game.state.pid, 'p_new');
    assert.equal(Game.state.player.name, 'New');
    assert.equal(Profile.hall.curId, 'p_new');
    assert.ok(running);
    assert.equal(File.otherSlot({ pid: 'p_new', items: {} }, Profile.hall), null);
    assert.notEqual(oldPid, 'p_new');

    // a file which passes the checks but doesn't load: the previous progress comes back.
    Game.state.getData('gold').value = 5;
    const gold = +Game.state.getData('gold').value;
    page.loadFile([file({ ...char('p_bad', 'Bad', 3), equip: 5, drops: { items: 5 }, explore: 5, bars: 5 })]);
    await until(() => SaveImport.stage === Import.READY, 'preview of a broken wizard');
    await page.loadConfirmed();
    assert.equal(SaveImport.stage, Import.ERROR);
    assert.equal(SaveImport.error, Import.RESTORED);
    assert.equal(Game.state.pid, 'p_new');
    assert.equal(+Game.state.getData('gold').value, gold);
    assert.ok(Game.loaded && running, 'the game runs again');
    Import.cancelImport();

    // --- Hall
    // a save which started earlier must not overwrite the new Hall.
    const { Persist } = await load('/src/modules/persist/persist.js');
    const saveChar = Persist.saveChar;
    let release;
    Persist.saveChar = async (...args) => {
        Persist.saveChar = saveChar;
        await new Promise(done => { release = done; });
        return saveChar.apply(Persist, args);
    };
    page.save();
    const halls = hallSave();
    page.loadFile([file(halls)]);
    await until(() => SaveImport.stage === Import.READY, 'preview of a Hall');
    html = await render(Dialog);
    assert.ok(html.includes('Tower') && html.includes('Ann') && html.includes('Bob'));
    const done = page.loadConfirmed();
    await until(() => release, 'earlier save');
    assert.equal(Game.state.pid, 'p_new');
    release();
    await done;
    assert.equal(SaveImport.stage, null, SaveImport.error);
    assert.equal(Game.state.pid, 'p_b');
    assert.equal(Game.state.player.name, 'Bob');
    assert.equal(Profile.hall.name, 'Tower');
    assert.equal((await Persist.loadChar('p_a')).name, 'Ann');

    // the wizard shown as the current one is the one who plays, and the others keep their places.
    for (const [what, change, , name] of goodHalls) {
        // nothing is left from the previous file to hide a mistake.
        for (const key of [...storage.keys()]) if (/chars\/[ph]_/.test(key)) storage.delete(key);
        const save = hallSave();
        change(save);
        page.loadFile([file(save)]);
        await until(() => SaveImport.stage === Import.READY, what);
        const { wizards } = SaveImport.info;
        assert.equal((await render(Dialog)).includes('Hall Upgrades: (progress is not in the file)'), !save.hall.items, `${what}: warning about upgrades`);
        await page.loadConfirmed();
        assert.equal(SaveImport.stage, null, what);
        assert.equal(Game.state.player.name, name, what);
        assert.equal(+Game.state.player.level, wizards.find(it => it.current).level, what);
        const taken = Profile.hall.chars.filter(c => !c.empty);
        assert.equal(taken.length, wizards.length, what);
        assert.equal(taken.indexOf(Profile.hall.getSlot()), wizards.findIndex(it => it.current), what);
        for (const [i, it] of wizards.entries())
            if (!it.missing) assert.equal((await Persist.loadChar(taken[i].pid)).items.player.name ?? 'Ann', it.name, what);

        // what the game exports now is accepted too.
        let again = null;
        page.makeLink = v => { again = copy(v); };
        await page.hallFile({ preventDefault() {} });
        res = File.readSave(JSON.stringify(again));
        assert.equal(res.type, File.HALL, `${what}: exported again`);
        assert.equal(res.info.wizards.find(it => it.current).name, name, what);
    }
    await page.setHallJSON(hallSave());

    // a Hall whose current wizard doesn't load.
    Game.state.player.name = 'Bob the unsaved';
    const broken = hallSave();
    broken.hall.name = 'Ruin';
    broken.chars[1] = { ...broken.chars[1], equip: 5, drops: { items: 5 }, explore: 5, bars: 5 };
    page.loadFile([file(broken)]);
    await until(() => SaveImport.stage === Import.READY, 'preview of a broken Hall');
    await page.loadConfirmed();
    assert.equal(SaveImport.error, Import.RESTORED);
    assert.equal(Profile.hall.name, 'Tower');
    assert.equal(Game.state.player.name, 'Bob the unsaved');
    assert.ok(running);
    Import.cancelImport();

    // the exported Hall has the current progress and can be loaded again.
    let exported = null;
    page.makeLink = v => { exported = copy(v); };
    Game.state.getData('gold').value = 3;
    await page.hallFile({ preventDefault() {} });
    res = File.readSave(JSON.stringify(exported));
    assert.equal(res.type, File.HALL);
    assert.equal(res.info.wizards.find(it => it.current).name, 'Bob the unsaved');
    const goldItem = exported.chars.find(c => c.pid === 'p_b').items.gold;
    assert.equal(+(goldItem?.val ?? goldItem), 3);

    // full storage: the preview still works.
    storageWorks = false;
    page.loadFile([file(wizard)]);
    await until(() => SaveImport.stage === Import.READY, 'preview without storage');
    Import.cancelImport();
    storageWorks = true;

    // --- sale
    const { readSale, sameSale, fittingIncome, roundIncome } = await load('/src/ui/safeguards/sale.js');
    const inv = Game.state.inventory;
    inv.max = 50;
    inv.removeAll();
    const make = id => Game.itemGen.instance(Object.assign(Game.state.getData(id), { locked: false, disabled: false }));
    const potions = Game.state.potions.slice(0, 3).map(it => make(it.id));
    potions[0].count = 5;
    potions[1].sell = { gems: 2 };
    potions[2].sell = { gold: 0, gems: 1 };
    potions.forEach(it => inv.add(it));
    const armor = make(Game.state.armors[0].id);
    inv.add(armor);
    const rateBefore = +Game.state.sellRate;

    const goldRes = Game.getData('gold'), gems = Game.getData('gems');
    const items = inv.items.filter(it => it.type === 'potion');
    assert.equal(items.length, 3);
    const sale = readSale(Game, items);
    assert.equal(sale.count, 7);
    assert.ok(sameSale(sale, readSale(Game, items)));
    goldRes.delta = gems.delta = 0;
    const wasInv = inv.items.length;
    for (const line of sale.lines) Game.trySell(line.item, inv, line.count);
    assert.equal(goldRes.delta, sale.income.gold, 'the shown gold is what the sale gives');
    assert.equal(gems.delta, sale.income.gems);
    assert.equal(inv.items.length, wasInv - 3);
    assert.ok(inv.items.some(it => it.id === armor.id), 'items out of the list stay');

    // limits
    goldRes.delta = 0;
    goldRes.max = 100;
    goldRes.value = 20;
    assert.equal(fittingIncome(goldRes, 320), 80);
    goldRes.delta = 30;
    assert.equal(fittingIncome(goldRes, 320), 50);
    goldRes.delta = 500;
    assert.equal(fittingIncome(goldRes, 320), 0);
    goldRes.delta = 0;
    assert.equal(fittingIncome(goldRes, 5), 5);
    assert.equal(fittingIncome({ value: 5 }, 10), null);
    assert.equal(roundIncome(12.349), 12.34);
    assert.equal(roundIncome(0.29), 0.29);

    // every change between the question and the answer is noticed.
    const fresh = () => {
        inv.removeAll();
        const list = Game.state.potions.slice(0, 2).map(it => make(it.id));
        list.forEach(it => { it.count = 2; it.sell = { gold: 10 }; inv.add(it); });
        return readSale(Game, inv.items);
    };
    const changes = {
        stack: () => { inv.items[0].count++; },
        price: () => { inv.items[0].sell = { gold: 11 }; },
        currency: () => { inv.items[0].sell = { gems: 10 }; },
        rate: () => { Game.state.sellRate = rateBefore + 0.25; },
        removed: () => { inv.removeAt(0); },
        added: () => { inv.add(make(Game.state.potions[2].id)); },
        replaced: () => { inv.removeAt(1); inv.add(make(Game.state.potions[2].id)); inv.items[1].count = 2; inv.items[1].sell = { gold: 10 }; },
    };
    const SellDialog = (await load('/src/ui/safeguards/sellDialog.vue')).default;
    for (const [name, change] of Object.entries(changes)) {
        const old = fresh();
        const events = [];
        const dialog = { ...SellDialog.methods, items: inv.items, sale: old, changed: false, $emit: (...args) => events.push(args) };
        change();
        assert.ok(!sameSale(old, readSale(Game, inv.items)), name);
        dialog.confirm();
        assert.deepEqual(events, [], `${name}: nothing is sold`);
        assert.ok(dialog.changed);
        dialog.confirm();
        assert.deepEqual(events.map(e => e[0]), ['sell', 'close'], name);
        assert.equal(events[0][1].length, inv.items.length);
        Game.state.sellRate = rateBefore;
    }
    fresh();
    html = await render(SellDialog, { items: inv.items });
    assert.match(html, /Sell \(4\)/);

    // the list and the button of the inventory.
    const Inventory = (await load('/src/ui/sections/inventory.vue')).default;
    const label = (listed, total) => Inventory.computed.sellLabel.call({ listed, inv: { items: { length: total } }, $tr: v => v });
    assert.equal(label(inv.items, 2), 'Sell All');
    assert.equal(label(inv.items, 5), 'Sell Shown (4)');
    const sold = [];
    Inventory.methods.sellAll.call({ inv, emit: (...args) => sold.push(args) }, readSale(Game, inv.items).lines);
    assert.deepEqual(sold.map(([event, it, , count]) => [event, it.id, count]), inv.items.map(it => ['sell', it.id, 2]).reverse());

    // --- comparison
    const { wornLike } = await load('/src/ui/safeguards/worn.js');
    const equip = Game.state.equip;
    const wearables = [...Game.state.armors, ...Game.state.weapons];
    const rings = wearables.filter(it => it.slot === 'fingers').slice(0, 3).map(it => make(it.id));
    assert.equal(rings.length, 3);
    equip.slots.fingers.item = [rings[0], rings[1]];
    assert.deepEqual(wornLike(equip, rings[2]).map(it => it.id), [rings[0].id, rings[1].id]);
    assert.deepEqual(wornLike(equip, rings[0]).map(it => it.id), [rings[1].id]);
    assert.deepEqual(wornLike(equip, { slot: 'nowhere' }), []);
    assert.deepEqual(wornLike(null, rings[0]), []);

    const Compare = (await load('/src/ui/safeguards/compareDialog.vue')).default;
    html = await render(Compare, { item: rings[2] });
    assert.ok(html.includes('Choose an equipped item above.'), 'nothing is chosen for the player');
    const other = Compare.computed.other;
    assert.equal(other.call({ worn: rings, chosen: null }), null);
    assert.equal(other.call({ worn: rings, chosen: rings[1].id }), rings[1]);
    assert.equal(other.call({ worn: rings.slice(0, 1), chosen: null }), rings[0]);

    // descriptions of all equipment work without the card under the pointer and match it.
    const { RollOver } = await load('/src/ui/popups/itemPopup.vue');
    const GDataView = (await load('/src/ui/items/gdata.vue')).default;
    const Card = (await load('/src/ui/safeguards/itemCard.js')).default;
    const clean = s => s.replace(/<!--.*?-->/g, '').replace(/ (class|style)="[^"]*"/g, '').replace(/ data-v-\w+/g, '');
    let compared = 0;
    const samples = [...wearables.map(it => it.id), 'c_caduceus', 'spr_jar_bees'];
    for (const id of samples) {
        const it = Game.state.getData(id) && make(id);
        if (!it) continue;
        Object.assign(RollOver, { item: null, source: null, context: null });
        const card = clean(await render(Card, { item: it }));
        Object.assign(RollOver, { item: it, source: Game.player, context: null });
        assert.equal(card, clean(await render(GDataView, { item: it })), id);
        compared++;
    }
    Object.assign(RollOver, { item: null, source: null, context: null });
    assert.ok(compared > 100, `only ${compared} items`);
} finally {
    Object.assign(console, real);
    await server.close();
}
console.log('OK: save files, loading and recovery, sale of a list, comparison of items');
