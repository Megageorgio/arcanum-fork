// Run with node scripts/check-discoveries.mjs. Marks of new items, links from the log and stored view settings.
// Uses the real game data and logic, no browser or network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import vue from '@vitejs/plugin-vue';

const root = path.resolve(import.meta.dirname, '..');
const src = dir => path.join(root, 'src', dir);

const storage = new Map();
let storageWorks = true;
const guard = fn => (...args) => {
    if (!storageWorks) throw new Error('storage is disabled');
    return fn(...args);
};
globalThis.localStorage = {
    getItem: guard(k => storage.get(k) ?? null),
    setItem: guard((k, v) => storage.set(k, String(v))),
    removeItem: guard(k => storage.delete(k)),
    key: i => [...storage.keys()][i],
    get length() { return storage.size; },
};
globalThis.window = globalThis;
globalThis.indexedDB = { open: () => ({}) };
globalThis.addEventListener ??= () => {};
globalThis.fetch = async url => {
    const file = path.join(root, 'data', String(url).replace(/^.*?data\//, '').replace(/\?.*$/, ''));
    const text = fs.readFileSync(file, 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(text), text: async () => text };
};

const server = await createServer({
    root, configFile: false, appType: 'custom', logLevel: 'error', plugins: [vue()],
    optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null },
    resolve: { alias: { modules: src('modules'), config: src('config'), data: path.join(root, 'data'), ui: src('ui'), remote: src('remote'), '@': src('') } },
    define: { __DEBUG: false, __CHEATS: false, __DIST: false, __CLOUD: false, __VERSION: '"check"' },
});
const output = { log: console.log, warn: console.warn, dir: console.dir };
console.log = console.warn = console.dir = () => {}; // the game logs a lot while loading.
const glossary = { articles: 0, paragraphs: 0 };
try {
    const load = file => server.ssrLoadModule(file);
    const Game = (await load('/src/game.js')).default;
    globalThis.game = Game;
    const events = await load('/src/events.js');
    const Events = events.default;
    const Settings = (await load('/src/modules/settings.js')).default;
    const Profile = (await load('/src/modules/profile.js')).default;
    const DataLoader = (await load('/src/dataLoader.js')).default;
    const store = await load('/src/ui/discoveries/store.js');
    const { Discoveries, isNew, hasNew, visit, seen, targetOf, goTo, pathTo, unlockTitle, sectionTitle, recentItems, setNote } = store;

    const copy = v => JSON.parse(JSON.stringify(v));
    let settingsFile = {};
    let writes = 0;
    Events.listen('save-settings', () => { writes++; settingsFile = copy(Settings); });
    const tick = (n = 1) => { while (n--) { Game.state.lastUpdate = Date.now() - 100; Game.update(); } };
    // the same order as in index.js
    const start = async save => {
        await Game.load(save, Profile.getHallItems());
        Settings.setSettings(copy(settingsFile));
        Events.dispatch('game-loaded');
        Profile.gameLoaded(Game);
    };
    const get = id => Game.state.getData(id);
    const unlock = id => { assert.notEqual(get(id).locked, false, `${id} is already unlocked`); get(id).doUnlock(Game); };
    // grouped messages wait for a tick without new ones.
    const flush = () => { Events.flushBuffer(); Events.flushBuffer(); };
    const fresh = () => Object.keys(Discoveries.data.fresh);

    await DataLoader.requestData();
    await Profile.loadHall();

    // --- the starting interface is not new
    await start(null);
    tick(40);
    assert.deepEqual(fresh(), []);
    assert.deepEqual(Discoveries.data.recent, []);
    assert.equal(hasNew('sect_main'), false);

    // --- a discovery marks its tab and itself, each until it is seen
    const task = Game.state.tasks.find(it => it.locked !== false && !it.hide && !it.locks && !it.start && !it.disabled && !it.hasTag('hall')).id;
    unlock(task);
    assert.ok(isNew(task) && hasNew('sect_main') && !hasNew('sect_skills'));
    assert.equal(Game.log.items.at(-1).title, unlockTitle(get(task)), 'the title must match the log');
    assert.equal(targetOf(Game.log.items.at(-1)).id, task);
    visit('sect_main');
    assert.ok(!hasNew('sect_main') && isNew(task), 'opening the tab must not clear its entries');
    seen(task, 'someone else');
    assert.ok(isNew(task));
    seen(task);
    assert.ok(!isNew(task));

    // --- a link exists only while its section is open, and it only opens tabs
    const skill = Game.state.skills.find(it => it.locked !== false && !it.hide && !it.locks && !it.start).id;
    const skills = get('sect_skills');
    assert.notEqual(skills.locked, false);
    unlock(skill);
    flush();
    const entry = Game.log.items.at(-1);
    assert.equal(entry.title, unlockTitle(get(skill)));
    assert.equal(targetOf(entry), null);
    assert.equal(goTo(get(skill)), false);
    assert.deepEqual(Discoveries.path, []);
    unlock('sect_skills');
    assert.ok(hasNew('sect_skills'));
    assert.equal(sectionTitle(' Unlocked: skills'), unlockTitle(skills));
    assert.equal(targetOf(entry).id, skill);
    const before = JSON.stringify(Game.state);
    assert.equal(goTo(get(skill)), true);
    assert.deepEqual([...Discoveries.path], ['sect_skills']);
    assert.equal(JSON.stringify(Game.state), before, 'a link must not change the game');
    // a section is seen once it is open, its entries are not.
    visit('sect_skills');
    assert.ok(isNew(skill) && !isNew('sect_skills') && !hasNew('sect_skills'));
    seen(skill);
    assert.ok(!isNew(skill));
    assert.equal(pathTo(Object.values(Game.state.items).find(it => it.type === 'spell' && it.locked !== false)), null);
    assert.equal(targetOf({ type: events.LogTypes.loot, title: entry.title }), null);
    assert.equal(targetOf({ type: events.LogTypes.unlock, title: 'Title Earned: Waif' }), null);

    // --- nothing hidden is reported
    const count = fresh().length;
    const recent = [...Discoveries.data.recent];
    for (const extra of [{ hide: true }, { suppressUnlock: true }, { type: 'event' }]) {
        Events.emit(events.EVT_UNLOCK, { id: 'x', name: 'x', type: 'task', typeName: 'task', hasTag: () => false, findTagProp: () => false, ...extra });
    }
    assert.equal(fresh().length, count);
    assert.deepEqual([...Discoveries.data.recent], recent);

    // --- grouped entries, both forms
    const bundled = Object.values(Game.state.items).filter(it => it.type === 'furniture' && it.locked !== false && !it.hide && !it.locks && !it.disabled && it.findTagProp?.('bundleUnlocks') && !it.hasTag('t_infrastructure'));
    unlock('sect_home');
    for (const it of bundled.slice(0, 3)) unlock(it.id);
    flush();
    const groups = Game.log.items.filter(it => /^\d+x .*Unlocked/.test(it.title));
    assert.ok(groups.some(it => !/Sections/.test(it.title)));
    for (const it of groups) assert.equal(pathTo(targetOf(it))?.[0], /Sections/.test(it.title) ? undefined : 'sect_home', it.title);
    const [a, b] = bundled.map(it => it.name);
    assert.ok(targetOf({ type: 2, title: `2x Furnitures Unlocked: ${a}, ${b}` }));
    assert.ok(targetOf({ type: 2, title: '2x Furnitures Unlocked', tooltipString: `${a.toTitleCase()}\n${b.toTitleCase()}` }));
    // items from different sections have no common place.
    assert.equal(targetOf({ type: 2, title: `2x Things Unlocked: ${a}, ${get(skill).name}` }), null);
    assert.equal(targetOf({ type: 2, title: '2x Things Unlocked: no such thing, nor this' }), null);
    assert.ok(hasNew('sect_home') && hasNew('sect_furniture'));
    visit('sect_home');
    assert.ok(!hasNew('sect_home') && hasNew('sect_furniture'));

    // --- the last three discoveries and the note
    assert.equal(Discoveries.data.recent.length, 3);
    assert.deepEqual(recentItems().map(it => it.id), bundled.slice(0, 3).map(it => it.id).reverse());
    setNote('n'.repeat(store.MAX_NOTE + 10));
    assert.equal(Discoveries.data.note.length, store.MAX_NOTE);
    setNote('after the garden: ask about runes');

    // --- reload: unseen marks stay, old items get none, unsaved discoveries have not happened
    const save = copy(Game.state);
    assert.ok(!JSON.stringify(save).includes('ask about runes'), 'nothing is stored in the save');
    const saved = fresh().sort();
    assert.ok(saved.length > 0);
    const later = Game.state.upgrades.find(it => it.locked !== false && !it.hide && !it.locks && !it.start && !it.disabled).id;
    unlock(later);
    assert.ok(isNew(later));
    const pid = Discoveries.pid;
    store.saveNow();
    assert.ok(writes > 0);
    await start(copy(save));
    assert.equal(Discoveries.pid, pid);
    assert.deepEqual(fresh().sort(), saved);
    assert.ok(!recentItems().some(it => it.id === later));
    assert.equal(Discoveries.data.note, 'after the garden: ask about runes');
    assert.equal(targetOf({ type: 2, title: entry.title }), null, 'links belong to the log of one session');

    // --- another character has data of its own
    store.saveNow();
    await start(null);
    assert.notEqual(Discoveries.pid, pid);
    assert.deepEqual(fresh(), []);
    assert.equal(Discoveries.data.note, '');
    assert.equal(settingsFile.discoveries[pid].note, 'after the garden: ask about runes');

    // --- damaged data is ignored
    settingsFile.discoveries[pid] = { fresh: { [task]: 'oops', nothing: ['sect_main'] }, recent: 'oops', note: 5 };
    await start(copy(save));
    assert.deepEqual(copy(Discoveries.data), { fresh: {}, recent: [], note: '' });

    // --- views: the component options with a plain object instead of a rendered instance
    const instance = (def, props = {}) => {
        const vm = { ...props, dispatch: Events.dispatch, locked: () => false, reslocked: it => it.locked !== false };
        for (const [k, f] of Object.entries(def.methods)) vm[k] = f.bind(vm);
        for (const [k, c] of Object.entries(def.computed)) {
            Object.defineProperty(vm, k, { get: (c.get ?? c).bind(vm), set: c.set?.bind(vm) });
        }
        return Object.assign(vm, def.data.call(vm));
    };
    const Furniture = (await load('/src/ui/sections/furniture.vue')).default;
    const reopen = (props = { spaceId: 'space' }) => {
        Settings.setSettings(copy(settingsFile));
        return instance(Furniture, props);
    };
    for (const it of Game.state.furnitures) if (!it.disabled) it.locked = false;
    const spaces = list => list.map(it => +(it.mod?.space ?? 0));
    let table = reopen();
    assert.deepEqual(copy(table.sort), { column: null, dir: 1 });
    table.setFurnSort('Space');
    const up = spaces(table.sortedViewable);
    assert.ok(up.length > 20 && new Set(up).size > 1);
    assert.deepEqual(up, [...up].sort((x, y) => x - y));
    table.setFurnSort('Space');
    assert.deepEqual([table.sortColumn, table.sortDir], ['Space', -1]);
    assert.deepEqual(spaces(table.sortedViewable), [...up].reverse());
    table = reopen();
    assert.deepEqual([table.sortColumn, table.sortDir], ['Space', -1], 'both fields are stored');
    // the domain has the same list without the space.
    assert.deepEqual(copy(reopen({}).sort), { column: null, dir: 1 });
    table.setFurnSort('Furnishing');
    assert.deepEqual([table.sortColumn, table.sortDir], ['Furnishing', 1]);
    table.chkSortDir = -1;
    assert.deepEqual([table.sortColumn, table.sortDir], ['Furnishing', -1], 'the direction must not replace the column');
    settingsFile.home = { sortColumn: 'oops', sortDir: 7 };
    assert.deepEqual(copy(reopen().sort), { column: null, dir: 1 });

    const Log = (await load('/src/ui/outlog.vue')).default;
    const openLog = () => { Settings.setSettings(copy(settingsFile)); return instance(Log); };
    const { LogTypes } = events;
    let log = openLog();
    for (const p in LogTypes) assert.ok(log.filter & LogTypes[p]);
    log.changed({ checked: false, value: String(LogTypes.loot) });
    log.changed({ checked: false, value: String(LogTypes.combat) });
    log.changed({ checked: true, value: String(LogTypes.combat) });
    log = openLog();
    assert.equal(log.filter & LogTypes.loot, 0);
    for (const p of ['event', 'unlock', 'combat']) assert.ok(log.filter & LogTypes[p], p);

    // --- a mark in the menu adds no text to the label
    const { createSSRApp } = await import('vue');
    const { renderToString } = await import('vue/server-renderer');
    const Menu = (await load('/src/ui/components/menu.vue')).default;
    const menu = async () => {
        const items = ['sect_main', 'sect_player'].map(get);
        const app = createSSRApp(Menu, { items, modelValue: items[1] });
        app.mixin({ methods: { $tr: s => s, $trName: (_, name) => name, itemOver() {} } });
        return renderToString(app);
    };
    const text = html => html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    const plain = await menu();
    assert.ok(!plain.includes('new-dot'));
    unlock(later);
    const marked = await menu();
    assert.equal(marked.split('new-dot').length, 2);
    assert.equal(text(marked), text(plain));

    // --- entries of every list keep their marks when the tab opens, and the screen follows the store
    const { effect } = await import('vue');
    const all = Object.values(Game.state.items);
    const lists = { spell: 'sect_spells', potion: 'sect_potions', locale: 'sect_raid', dungeon: 'sect_raid', clash: 'sect_raid', skill: 'sect_skills', 'Glossary entry': 'sect_glossary' };
    const closed = it => it.locked !== false && !it.hide && !it.locks && !it.start && !it.disabled && !it.suppressUnlock;
    for (const [type, tab] of Object.entries(lists)) {
        const it = all.find(it => it.type === type && closed(it));
        assert.ok(it, `no locked ${type}`);
        let shown;
        const watching = effect(() => { shown = isNew(it.id); });
        assert.equal(shown, false);
        unlock(it.id);
        assert.ok(shown && hasNew(tab), type);
        visit(tab);
        assert.ok(shown && !hasNew(tab), `${type}: opening the tab must not clear its entries`);
        seen(it.id);
        assert.equal(shown, false, `${type}: the mark must leave the screen at once`);
        watching.effect.stop();
    }
    // the glossary shows entries of the hall as well.
    const hallEntries = Profile.hall.glossaryentries;
    assert.ok(hallEntries.length > 0);
    for (const it of hallEntries) assert.ok(get(it.id) === it || get(it.id)?.id === it.id, it.id);
    const hallEntry = hallEntries.find(closed);
    assert.ok(hallEntry, 'no locked entry in the hall');
    hallEntry.doUnlock(Game);
    visit('sect_glossary');
    assert.ok(isNew(hallEntry.id));
    seen(hallEntry.id);

    // --- marks in the lists: only on visible rows, on the title while a group is closed, never twice
    const renderList = async (file, props) => {
        const app = createSSRApp((await load(file)).default, props);
        app.provide('selected', null);
        app.mixin({ methods: { $tr: s => s, $trName: (_, name) => name, itemOver() {}, emit() {} } });
        const html = await renderToString(app);
        return { text: text(html), marks: html.split('class="new-dot').length - 1 };
    };
    const pair = type => {
        const two = all.filter(it => it.type === type && closed(it)).slice(0, 2);
        assert.equal(two.length, 2, type);
        for (const it of two) unlock(it.id);
        return two;
    };
    for (const [file, type, prop] of [['spellschool', 'spell', 'spells'], ['potionschool', 'potion', 'potions']]) {
        const [one, two] = pair(type);
        const show = (isOpen, list = [one, two], more = {}) => renderList(`/src/ui/${file}.vue`, { [prop]: list, school: 'x', isOpen, ...more });
        assert.equal((await show(true)).marks, 2, type);
        assert.equal((await show(false)).marks, 1, `${type}: a closed group has one mark`);
        assert.equal((await show(false, [two])).marks, 1);
        seen(one.id);
        assert.equal((await show(true)).marks, 1);
        assert.equal((await show(false, [one])).marks, 0, 'a mark hidden by the filter must not be on the title');
        if (type === 'spell') for (const isOpen of [true, false]) assert.equal((await show(isOpen, [one, two], { mode: 'scraft' })).marks, 0);
        const marks = await show(true);
        seen(two.id);
        assert.deepEqual(await show(true), { text: marks.text, marks: 0 }, 'a mark adds no text');
    }
    const [firstSkill] = pair('skill');
    assert.equal((await renderList('/src/ui/items/skill.vue', { skill: firstSkill })).marks, 1);
    seen(firstSkill.id);
    assert.equal((await renderList('/src/ui/items/skill.vue', { skill: firstSkill })).marks, 0);

    const [known, news] = pair('Glossary entry');
    const secret = all.find(it => it.type === 'Glossary entry' && closed(it));
    seen(known.id);
    const group = (await load('/src/ui/panes/entryGroup.vue')).default;
    const entries = hide => renderList('/src/ui/panes/entryGroup.vue', { items: [known, news, secret], group: 'x', hide });
    const visible = await entries({});
    assert.equal(visible.marks, 1);
    assert.ok(!visible.text.toLowerCase().includes(secret.name.toLowerCase()), 'locked entries stay hidden');
    assert.equal((await entries({ [news.id]: true })).marks, 0);
    const title = (items, isOpen = false) => group.computed.newInside.call({ isOpen, shown: items });
    assert.deepEqual([title([known, news]), title([known]), title([known, news], true)], [true, false, false]);

    // --- a link opens the nested tab too, although its menu is created on the way
    const { createRenderer, h, nextTick, reactive } = await import('vue');
    const node = parent => ({ parent, closest: () => null });
    const { createApp } = createRenderer({
        createElement: () => node(null), createText: () => node(null), createComment: () => node(null),
        insert(el, parent) { el.parent = parent; }, remove(el) { el.parent = null; },
        setText() {}, setElementText() {}, patchProp() {}, parentNode: el => el.parent, nextSibling: () => null,
    });
    // the server build has no client template, and its setup only works while rendering to a string.
    const TestMenu = { ...Menu, setup: undefined, render() { return h('div', this.$slots[this.itemId(this.modelValue)]?.()); } };
    const [main, home, furniture, converters] = ['sect_main', 'sect_home', 'sect_furniture', 'sect_converters'].map(get);
    const open = reactive({ outer: 'sect_main', inner: 'sect_converters' });
    const nested = () => h(TestMenu, { items: [furniture, converters], modelValue: get(open.inner), 'onUpdate:modelValue': it => { open.inner = it.id; } });
    const menus = createApp({
        render: () => h(TestMenu, { items: [main, home], modelValue: get(open.outer), 'onUpdate:modelValue': it => { open.outer = it.id; } }, { sect_home: nested }),
    });
    const failures = [];
    menus.config.errorHandler = err => failures.push(err);
    menus.mount(node(null));
    Discoveries.path = ['sect_home', 'sect_furniture'];
    for (let i = 0; i < 5; i++) await nextTick();
    assert.deepEqual(failures, []);
    assert.deepEqual(copy(open), { outer: 'sect_home', inner: 'sect_furniture' });
    assert.deepEqual([...Discoveries.path], []);
    menus.unmount();

    // --- glossary: the text of every article is shown in the chosen language, line by line
    const Glossary = (await load('/src/ui/sections/glossary.vue')).default;
    const globalMixin = (await load('/src/globalMixin.js')).default;
    const { setLanguage } = await load('/src/i18n/display.js');
    const empty = { render: () => null };
    // the template of the filter reads this, which only exists in a browser.
    const opened = entry => ({ ...Glossary, components: { ...Glossary.components, filterbox: empty }, created() { Glossary.created.call(this); this.selected = entry; } });
    const entities = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
    const article = async (entry, lang) => {
        setLanguage(lang);
        const html = await renderToString(createSSRApp(opened(entry)).mixin(globalMixin));
        const part = name => new RegExp(`<div class="${name}"[^>]*>([^<]*)</div>`).exec(html)?.[1].replace(/&(?:amp|lt|gt|quot|#39);/g, s => entities[s]);
        return { title: part('boldlarge'), desc: part('glossdesc') };
    };
    const byId = id => Game.state.glossaryentries.concat(hallEntries).find(it => it.id === id);

    const master = byId('gloss_master_specs');
    assert.deepEqual(await article(master, 'en'), { title: "🛠️Master's Background", desc: [
        "➢ You've secured an apprenticeship to a master wizard. But what sort of wizard are they?",
        '',
        '➢ Like many choices in Theory of Magic, you can only choose one background for your master. These choices are your chance to put your stamp on your wizard and make them truly your own. Some are very significant, and others (like this one) are fairly trivial. All of them are a chance to decide what kind of wizard you want your character to be.',
        '',
        '➢ Right now, you can only choose Studious Master. But depending on what you achieve, future apprentices may have more options available.',
    ].join('\n') });
    assert.deepEqual(await article(master, 'ru'), { title: '🛠️Прошлое наставника', desc: [
        '➢ Вас взял в ученики опытный волшебник. Но что это за волшебник?',
        '',
        '➢ Как и во многих других случаях в Theory of Magic, прошлое наставника можно выбрать только один раз. Такие решения придают вашему волшебнику индивидуальность. Одни очень важны, другие, как это, почти ни на что не влияют. Но все они позволяют решить, каким волшебником станет ваш персонаж.',
        '',
        '➢ Пока доступен только «Учёный наставник». У будущих учеников может быть больше вариантов — всё зависит от ваших достижений.',
    ].join('\n') });

    const plainEntry = byId('gloss_hp_zero');
    assert.equal((await article(plainEntry, 'en')).desc, [
        '➢ You\'ve managed to reduce your maximum life to zero through penalties!',
        '➢ Most likely, you stacked percentage penalties from equipment and upgrades until they reached -100%.',
        '➢ You won\'t be able to adventure like this.',
        '➢ Consider removing some of the offending equipment and perhaps choosing different enchantment or crafting options.',
    ].join('\n'));
    assert.equal((await article(plainEntry, 'ru')).desc, [
        '➢ Вы умудрились снизить максимальное здоровье до нуля штрафами!',
        '➢ Скорее всего, процентные штрафы от снаряжения и улучшений сложились до -100%.',
        '➢ В таком состоянии в приключение не отправиться.',
        '➢ Попробуйте снять часть снаряжения, виноватого в этом, или выберите другие чары или способы изготовления.',
    ].join('\n'));

    const articles = [...new Set(Game.state.glossaryentries.concat(hallEntries))];
    const MARK = /^\s*(?:[➢•]\s*)?/u;
    assert.equal(new Set(articles.map(it => it.id)).size, articles.length, 'every article is counted once');
    const problems = [];
    for (const it of articles) {
        const before = JSON.stringify(it.desc);
        const source = [it.desc].flat().join('\n');
        const en = await article(it, 'en');
        const ru = await article(it, 'ru');
        assert.equal(en.desc, source, `${it.id}: English is shown as is`);
        const [from, to] = [en.desc.split('\n'), ru.desc.split('\n')];
        assert.equal(to.length, from.length, `${it.id}: the lines must stay`);
        from.forEach((line, i) => {
            const mark = MARK.exec(line)[0];
            const [a, b] = [line.slice(mark.length), to[i].slice(mark.length)];
            if (!line.trim()) { if (to[i] !== line) problems.push([it.id, 'blank line', to[i]]); return; }
            glossary.paragraphs++;
            if (!to[i].startsWith(mark)) problems.push([it.id, 'marker', line, to[i]]);
            else if (!/[а-яё]/i.test(b)) problems.push([it.id, 'not translated', line]);
            else if (/^\p{L}/u.test(a) && /^\p{L}/u.test(b) && /^\p{Lu}/u.test(a) !== /^\p{Lu}/u.test(b)) problems.push([it.id, 'first letter', line, to[i]]);
        });
        assert.equal(JSON.stringify(it.desc), before, `${it.id}: the data must not change`);
        glossary.articles++;
    }
    assert.deepEqual(problems, []);
    assert.ok(glossary.articles > 40 && glossary.paragraphs > 300);

    // a line without a translation stays as written, the others are still translated.
    const [firstLine] = master.desc;
    const mixed = { id: 'x', name: 'missing-123', desc: [firstLine, '', '➢ missing <b>123</b> & "so on".'] };
    assert.equal((await article(mixed, 'ru')).desc, ['➢ Вас взял в ученики опытный волшебник. Но что это за волшебник?', ...mixed.desc.slice(1)].join('\n'));
    assert.equal((await article(mixed, 'en')).desc, mixed.desc.join('\n'));

    // an open article follows the language switch. Only the server render function is built, so compile the same template.
    const { compile } = await import('vue');
    const sfc = fs.readFileSync(src('ui/sections/glossary.vue'), 'utf8');
    const template = sfc.slice(sfc.indexOf('<template>') + '<template>'.length, sfc.lastIndexOf('</template>'));
    let page;
    const { createApp: createPage } = createRenderer({
        createElement: () => node(null), createText: () => node(null), createComment: () => node(null),
        insert(el, parent) { el.parent = parent; }, remove(el) { el.parent = null; },
        setText() {}, setElementText(el, value) { el.text = value; },
        patchProp(el, key, _, value) { if (key === 'class' && value === 'glossdesc') page = el; },
        parentNode: el => el.parent, nextSibling: () => null,
    });
    const live = createPage({ ...opened(master), setup: undefined, ssrRender: undefined, render: compile(template), components: { filterbox: empty, entries: empty } });
    live.mixin(globalMixin);
    live.config.errorHandler = err => failures.push(err);
    setLanguage('en');
    live.mount(node(null));
    const english = page.text;
    assert.equal(english, master.desc.join('\n'));
    setLanguage('ru');
    await nextTick();
    assert.equal(page.text, (await article(master, 'ru')).desc);
    setLanguage('en');
    await nextTick();
    assert.equal(page.text, english);
    assert.deepEqual(failures, []);
    live.unmount();

    // --- text size
    const { textScale, setTextScale } = await load('/src/ui/discoveries/textScale.js');
    globalThis.document = { documentElement: { style: {} } };
    const { style } = document.documentElement;
    assert.equal(textScale.value, 100);
    setTextScale('130');
    assert.deepEqual([textScale.value, style.fontSize, storage.get('arcanum.ui.textScale')], [130, '130%', '130']);
    setTextScale(5000);
    assert.deepEqual([textScale.value, style.fontSize], [100, '']);
    storageWorks = false;
    setTextScale(115);
    assert.deepEqual([textScale.value, style.fontSize], [115, '115%']);
    storageWorks = true;
    delete globalThis.document;

    // --- hidden panels: a preference of the browser which only changes the view
    const PANELS_KEY = 'arcanum.ui.hiddenPanels';
    const { PANELS, panels, setPanel, showAllPanels, allShown } = await load('/src/ui/panels/panels.js');
    const panelIds = Object.keys(PANELS);
    const reloaded = async tag => copy((await load(`/src/ui/panels/panels.js?check=${tag}`)).panels); // a new copy of the module, as after a reload
    const everything = { resources: true, vitals: true, log: true, strip: true };
    assert.equal(storage.has(PANELS_KEY), false);
    assert.deepEqual(copy(panels), everything, 'everything is shown at first');
    for (const id of panelIds) {
        setPanel(id, false);
        assert.deepEqual(copy(panels), { ...everything, [id]: false }, 'each panel on its own');
        assert.deepEqual(await reloaded(id), { ...everything, [id]: false }, 'remembered at once');
        assert.equal(allShown(), false);
        setPanel(id, true);
    }
    assert.ok(allShown());
    setPanel('quickbar', false);
    assert.deepEqual(copy(panels), everything, 'only known panels');
    storage.set(PANELS_KEY, '{"log":0} nothing log');
    assert.deepEqual(await reloaded('damaged'), { ...everything, log: false });
    storageWorks = false;
    assert.deepEqual(await reloaded('blocked'), everything);
    setPanel('log', false);
    assert.equal(panels.log, false, 'works without storage');
    showAllPanels();
    assert.deepEqual(copy(panels), everything);
    storageWorks = true;

    // the views themselves, with the real translations. The narrow strip needs a narrow screen.
    globalThis.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
    const view = async (file, props) => {
        const def = (await load(file)).default;
        // the bars use "this" in their template, which the server build does not have.
        const components = { ...def.components, ...(def.components?.progbar && { progbar: { ssrRender() {} } }) };
        return renderToString(createSSRApp({ ...def, components }, props).mixin(globalMixin));
    };
    const views = async () => ({
        list: await view('/src/ui/panes/resources.vue', { items: Game.state.resources.slice() }),
        vitals: await view('/src/ui/panes/vitals.vue', { state: Game.state }),
        log: await view('/src/ui/outlog.vue'),
    });
    /** Whether the element with this class is there, and whether it is shown. */
    const state = (html, name) => {
        const tag = new RegExp(`<div[^>]*class="(?:[^"]* )?${name}(?: [^"]*)?"[^>]*>`).exec(html)?.[0];
        return tag ? (/display:\s*none/.test(tag) ? 'hidden' : 'shown') : 'absent';
    };
    const layout = html => ({
        resources: state(html.list, 'res-list'), strip: state(html.list, 'res-strip'), bars: state(html.vitals, 'statbars'),
        vitals: state(html.vitals, 'vitals'), stop: state(html.vitals, 'separate-run'), tasks: state(html.vitals, 'running'), log: state(html.log, 'log-view'),
    });
    const usual = { resources: 'shown', strip: 'shown', bars: 'shown', vitals: 'shown', stop: 'shown', tasks: 'shown', log: 'shown' };
    // the settings are the same as in the game, whichever views were opened before.
    const usualViews = await views();
    assert.deepEqual(layout(usualViews), usual);
    assert.ok(!usualViews.vitals.includes('run-only'));
    // in development a comment beside the root element would make it a fragment, and hiding single entries needs the element.
    assert.match(usualViews.vitals, /^<div/);
    const [gameBefore, settingsBefore, logBefore] = [JSON.stringify(Game.state), JSON.stringify(Settings.vars), Game.log.items.length];
    const saves = () => [...storage].filter(([k]) => k !== PANELS_KEY);
    const savesBefore = copy(saves());
    const changes = { resources: { resources: 'hidden' }, vitals: { bars: 'hidden' }, log: { log: 'hidden' }, strip: { strip: 'absent' } };
    for (const id of panelIds) {
        setPanel(id, false);
        assert.deepEqual(layout(await views()), { ...usual, ...changes[id] }, id);
        setPanel(id, true);
    }
    for (const id of panelIds) setPanel(id, false);
    const bareViews = await views();
    assert.deepEqual(layout(bareViews), Object.assign({}, usual, ...Object.values(changes)), 'running tasks and their buttons always stay');
    assert.match(bareViews.vitals, /class="[^"]*run-only/);
    assert.match(text(bareViews.vitals), /Stop All/);
    // hidden is not removed, and new messages still arrive.
    assert.equal(text(bareViews.log), text(usualViews.log));
    Game.log.log('panel check', 'written while hidden', LogTypes.event);
    assert.equal(Game.log.items.length, logBefore + 1);
    assert.match(await view('/src/ui/outlog.vue'), /written while hidden/);
    assert.equal(JSON.stringify(Game.state), gameBefore, 'the game does not change');
    assert.equal(JSON.stringify(Settings.vars), settingsBefore, 'filters, pins and groups do not change');
    assert.deepEqual(copy(saves()), savesBefore, 'saves do not change');

    // the room of hidden panels goes to the section.
    const { panelClass } = (await load('/src/ui/main.vue')).default.computed;
    const classes = () => Object.entries(panelClass.call({ panels })).filter(([, on]) => on).map(([name]) => name);
    assert.deepEqual(classes(), ['no-vitals', 'fewer', 'bare']);
    setPanel('vitals', true);
    assert.deepEqual(classes(), ['fewer']);

    // the choices in the settings.
    const choices = async lang => {
        setLanguage(lang);
        const html = await view('/src/ui/panels/panelSettings.vue');
        return {
            names: [...html.matchAll(/<label for="([^"]*)"[^>]*>([^<]*)<\/label>\s*<input[^>]*id="([^"]*)"/g)].map(([, a, name, b]) => { assert.equal(a, b); return name; }),
            on: [...html.matchAll(/<input[^>]*>/g)].map(([tag]) => / checked/.test(tag)),
            reset: !/<button[^>]* disabled/.test(html), button: /<button[^>]*>([^<]*)</.exec(html)[1].trim(),
        };
    };
    assert.deepEqual(await choices('en'), { names: ['Resources', 'Vitals', 'Log', 'Top row on narrow screens'], on: [false, true, false, false], reset: true, button: 'Show all panels' });
    assert.deepEqual(await choices('ru'), { names: ['Ресурсы', 'Показатели', 'Журнал', 'Верхняя строка на узком экране'], on: [false, true, false, false], reset: true, button: 'Показать все панели' });
    showAllPanels();
    const back = await choices('en');
    assert.deepEqual([back.on, back.reset], [[true, true, true, true], false]);
    assert.deepEqual(classes(), []);
    assert.deepEqual(await reloaded('restored'), everything);
    assert.deepEqual(layout(await views()), usual);
    delete globalThis.matchMedia;

    // --- long Russian words
    const { hyphenate } = await load('/src/ui/discoveries/hyphenate.js');
    const parts = hyphenate('Самосовершенствование').split('\u00AD');
    assert.equal(parts.join(''), 'Самосовершенствование');
    assert.ok(parts.length > 3 && parts.every(p => /[аеёиоуыэюя]/i.test(p)), parts.join('-'));
    assert.ok(parts[0].length > 2 && parts.at(-1).length > 2);
    for (const same of ['Чистка конюшен', 'Self-Improvement', '', undefined]) assert.equal(hyphenate(same), same);
    for (const dict of ['core', 'magic', 'world', 'ui']) {
        for (const word of Object.values(JSON.parse(fs.readFileSync(src(`i18n/ru/${dict}.json`), 'utf8')))) {
            assert.equal(hyphenate(word).replaceAll('\u00AD', ''), word.replaceAll('\u00AD', ''));
        }
    }
} finally {
    Object.assign(console, output);
    await server.close();
}
console.log('OK: new marks, marks in lists, log links, recap data, reload, characters, furniture sorting, log filters, text size, hidden panels, hyphens');
console.log(`OK: glossary EN/RU, ${glossary.articles} articles, ${glossary.paragraphs} paragraphs`);
process.exit(0);
