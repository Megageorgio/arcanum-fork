// Run with node scripts/check-inspect.mjs. Inspect mode, quick slots, warnings and fast-forward time, no browser or network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import vue from '@vitejs/plugin-vue';
import { reactive, toRaw, createSSRApp, nextTick } from 'vue';

const root = path.resolve(import.meta.dirname, '..');
const src = dir => path.join(root, 'src', dir);

globalThis.localStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } }; // storage may be unavailable.
globalThis.window = { localStorage: globalThis.localStorage, indexedDB: { open: () => ({}) }, addEventListener() {}, removeEventListener() {} };
const server = await createServer({
    root, configFile: false, appType: 'custom', logLevel: 'error', plugins: [vue()],
    optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null },
    resolve: { alias: { modules: src('modules'), config: src('config'), data: path.join(root, 'data'), ui: src('ui'), remote: src('remote'), '@': src('') } },
    define: { __DEBUG: false, __CHEATS: false, __DIST: false, __CLOUD: false, __VERSION: '"check"' },
});
const log = console.log, warn = console.warn;
try {
    console.log = console.warn = () => {}; // the game logs a lot while loading.
    const load = async file => { const m = await server.ssrLoadModule(file); return m.default ?? m; };
    const { renderToString } = await import('vue/server-renderer');
    const Game = await load('/src/game.js');
    const Settings = await load('/src/modules/settings.js');
    const Profile = await load('/src/modules/profile.js');
    const Quickbars = await load('/src/composites/quickbars.js');
    const Main = await load('/src/ui/main.vue');
    const Runner = await load('/src/modules/runner.js');
    const Warn = await load('/src/ui/popups/warn.vue');
    const globalMixin = await load('/src/globalMixin.js');
    const { RollOver, ItemOver, ItemOut, PinItem } = await server.ssrLoadModule('/src/ui/popups/itemPopup.vue');
    const inspect = await server.ssrLoadModule('/src/ui/inspect/inspect.js');
    const actions = await server.ssrLoadModule('/src/ui/inspect/quickActions.js');
    const time = await server.ssrLoadModule('/src/ui/inspect/fastForward.js');

    const item = (id, more = {}) => ({ id, name: id, type: 'task', locked: false, disabled: false, locks: 0, maxed: () => false, canUse: () => true, ...more });
    const task = item('clean stables'), other = item('chores'), danger = item('danger', { warn: true });
    const upgrade = item('satchel', { type: 'upgrade' }), greyed = item('greyed', { canUse: () => false, warn: true });
    const bars = new Quickbars({ bars: [{}], index: 0 });
    bars.revive({ findData: () => null });
    Game.state = reactive({
        bars, tasks: [task, other, danger, greyed], upgrades: [upgrade], quests: [], classes: [], player: { name: 'Me' },
        setQuickSlot(it, num) { this.bars.active.setSlot(it, num); },
        getQuickSlot(num) { return this.bars.active.getSlot(num); },
        findInstance: () => null,
    });
    Game.player ??= { context: Game };
    Profile.hall = { tasks: [item('hall task')] };

    // --- quick slots go through the warning of the item, one confirmation is one use
    const used = [];
    Game.tryItem = it => { used.push(it.id); };
    const warning = { ...Warn.data(), $emit: (_, ...args) => page.onConfirmed(...args) };
    for (const name in Warn.methods) warning[name] = Warn.methods[name];
    const page = { $refs: { warn: warning }, state: Game.state, dispatch() {}, isMainLoopActive: () => true };
    for (const name of ['onItem', 'onConfirmed', 'doQuickslot', 'keyDown']) page[name] = Main.methods[name];
    globalThis.Element ??= class {};
    const digit = (n, more = {}) => page.keyDown({ key: String(n), code: 'Digit' + n, target: null, ...more });

    digit(1);
    page.doQuickslot(undefined);
    page.onItem(null);
    assert.deepEqual(used, [], 'an empty slot does nothing');
    actions.toggleSlot(task, 1);
    actions.toggleSlot(danger, 2);
    actions.toggleSlot(greyed, 3);
    digit(1);
    assert.deepEqual(used, ['clean stables']);
    digit(3);
    assert.equal(warning.item, null, 'no question about an action which is not available');
    digit(2);
    assert.equal(used.length, 1, 'the warning comes first');
    assert.equal(toRaw(warning.item), danger);
    warning.nowarn = false;
    const second = item('second', { warn: true });
    actions.toggleSlot(second, 4);
    digit(4);
    assert.equal(toRaw(warning.item), danger, 'a key does not replace an open question');
    digit(1);
    page.doQuickslot(Game.state.getQuickSlot(1));
    assert.equal(used.length, 1, 'no other slot is used while a question is open');
    digit(5, { shiftKey: true });
    assert.equal(used.length, 1);
    warning.confirm();
    warning.confirm();
    assert.deepEqual(used, ['clean stables', 'danger'], 'one confirmation, one use');
    assert.equal(danger.warn, true);
    digit(2);
    warning.cancel();
    warning.confirm();
    assert.equal(used.length, 2, 'cancel uses nothing');
    const quickbarSource = fs.readFileSync(src('ui/quickbar.vue'), 'utf8');
    assert.match(quickbarSource, /class="remove"[^>]*@click\.stop="bar\.clear\(i\)"/);
    const Quickbar = await load('/src/ui/quickbar.vue');
    const emitted = [];
    const bar = { clearing: true, bar: Game.state.bars.active, emit: (...a) => emitted.push(a) };
    Quickbar.methods.press.call(bar, Game.state.getQuickSlot(4), 3);
    assert.equal(emitted.length, 0, 'clearing a slot does not use it');
    assert.equal(Game.state.getQuickSlot(4).item, null);

    // --- slots: all ten, replaced and taken out at once, only things which have a use
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]) {
        actions.toggleSlot(other, n);
        assert.equal(toRaw(bars.active.slots[n ? n - 1 : 9].item), other, `slot ${n}`);
    }
    assert.deepEqual(actions.slotList(other).map(s => s.num), [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]);
    assert.ok(actions.slotList(other).every(s => s.mine));
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]) actions.toggleSlot(other, n);
    assert.ok(bars.active.slots.every(s => s.item == null));
    for (const type of ['resource', 'stat', 'monster', 'encounter', 'class', 'state', 'enchant', 'player']) {
        assert.equal(actions.canSlot(item('x', { type })), false, type);
        actions.toggleSlot(item('x', { type }), 5);
    }
    assert.ok(bars.active.slots.every(s => s.item == null));
    assert.equal(actions.canSlot([task]), false);
    assert.equal(actions.canSlot('text'), false);
    assert.equal(actions.canSlot(item('ring', { type: 'armor', instanced: true })), false);
    assert.equal(actions.canSlot(item('elixir', { type: 'potion', instanced: true, consume: true })), true);

    // --- favourites: the same list as on the main tab, with its limits
    Settings.setSettings({});
    const listed = reactive((Settings.getSubVars('main').favourite = {})); // the way the main tab holds it
    actions.toggleFavourite(reactive(task));
    assert.equal(listed['clean stables'], true);
    actions.toggleFavourite(task);
    assert.equal(listed['clean stables'], false);
    assert.equal(actions.canFavourite(upgrade), true);
    assert.equal(actions.canFavourite(Profile.hall.tasks[0]), true);
    for (const no of [item('gold', { type: 'resource' }), item('sofa', { type: 'furniture' }), [task], null]) assert.equal(actions.canFavourite(no), false);
    upgrade.maxed = () => true;
    assert.equal(actions.canFavourite(upgrade), false, 'the list would not show it');

    // --- inspect mode
    const listeners = {};
    const target = { addEventListener: (t, f) => (listeners[t] = f), removeEventListener: t => delete listeners[t] };
    const elm = ({ card, tag = 'button', pass = false, disabled = [] } = {}) => {
        const self = {
            isConnected: true,
            closest: s => ((s.includes('data-inspect-pass') ? pass : s.startsWith('button') ? tag === 'button' : false) ? self : null),
            querySelectorAll: () => disabled,
            getBoundingClientRect: () => ({ left: 10, right: 50, top: 10, bottom: 30 }),
            dispatchEvent(e) { assert.equal(e.type, 'mouseenter'); if (card) ItemOver({ currentTarget: self }, card); },
        };
        return self;
    };
    const send = (type, to, more = {}) => {
        const e = { type, target: to, detail: 1, clientX: 20, clientY: 20, stopped: false, preventDefault() {}, stopImmediatePropagation() { e.stopped = true; }, ...more };
        listeners[type](e);
        return e.stopped;
    };
    const press = to => ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].map(t => send(t, to));
    const key = (more, to = elm()) => send('keydown', to, more);
    const all = v => Array(5).fill(v);
    const button = elm({ pass: true });
    const stop = inspect.listenInspect(() => button, target);

    assert.deepEqual(press(elm({ card: task })), all(false), 'normal clicks are not touched');
    assert.equal(RollOver.item, null);
    // a touch opens no card, a mouse on the same device does. Inspecting by touch is below.
    const enter = card => ItemOver({ currentTarget: elm(), isTrusted: true }, card);
    send('pointerover', elm(), { pointerType: 'touch' });
    enter(task);
    assert.equal(RollOver.item, null, 'a touch leaves no card above the buttons');
    for (const pointerType of ['mouse', 'pen']) {
        send('pointerover', elm(), { pointerType });
        enter(task);
        assert.equal(toRaw(RollOver.item), task, pointerType);
        ItemOut();
        send('pointerover', elm(), { pointerType: 'touch' });
    }
    ItemOver({ currentTarget: elm() }, upgrade); // a stale hover card
    inspect.startInspect(button);
    assert.equal(RollOver.item, null);
    assert.ok(RollOver.pinned && RollOver.text);
    assert.deepEqual(press(elm({ card: task })), all(true), 'nothing reaches the page, hold-to-repeat included');
    assert.equal(toRaw(RollOver.item), task);
    assert.equal(RollOver.text ?? null, null);
    ItemOver({ currentTarget: elm() }, other);
    ItemOut({ target: elm() });
    assert.equal(toRaw(RollOver.item), task, 'a pinned card ignores the pointer');
    press(elm({ tag: 'div' }));
    assert.equal(toRaw(RollOver.item), task, 'an empty place keeps the card');
    press(elm({ tag: 'td', disabled: [elm({ card: greyed })] }));
    assert.equal(toRaw(RollOver.item), greyed, 'a disabled button is found by its place');
    press(elm());
    assert.equal(RollOver.item, null);
    assert.ok(RollOver.text, 'a button without a description is blocked and says so');
    assert.deepEqual(press(elm({ pass: true })), all(false), 'navigation works');
    assert.equal(send('click', elm({ card: other }), { detail: 0 }), true, 'Enter on a focused button');
    assert.equal(toRaw(RollOver.item), other);

    send('mousedown', elm({ card: task }));
    assert.equal(key({ key: 'Escape' }), true);
    assert.equal(inspect.Inspect.active, false);
    assert.equal(RollOver.item, null);
    assert.equal(send('mouseup', elm()), true, 'the release of a blocked press is blocked too');
    assert.equal(send('click', elm({ card: task })), true);
    assert.equal(RollOver.item, null);
    assert.deepEqual(press(elm({ card: task })), all(false));
    send('mousedown', elm());
    inspect.startInspect(button);
    assert.equal(send('mouseup', elm()), false, 'a repeat started before the mode can stop');
    inspect.stopInspect();

    // keys: nothing is used while inspecting, Shift + number still fills a slot
    const loadouts = [];
    Game.state.spellLoadouts = { items: [{ id: 'first' }], changeLoadout: (_, id) => loadouts.push(id) };
    actions.toggleSlot(other, 1);
    used.length = 0;
    inspect.startInspect(button);
    digit(1);
    digit(1, { code: 'Numpad1' });
    digit(1, { shiftKey: true }); // the card has only text, there is nothing to put into the slot
    digit(1, { altKey: true });
    page.doQuickslot(Game.state.getQuickSlot(1));
    assert.deepEqual(used, []);
    assert.deepEqual(loadouts, []);
    press(elm({ card: task }));
    digit(7, { shiftKey: true });
    assert.equal(toRaw(bars.active.slots[6].item), task, 'assigned');
    assert.deepEqual(used, [], 'and not used');
    key({ key: 'Escape' });
    digit(1);
    digit(1, { altKey: true });
    assert.deepEqual(used, ['chores'], 'works again after the mode');
    assert.deepEqual(loadouts, ['first']);

    // a window with a question: the mode can't start above it and does not take its Escape
    let modal = {};
    button.ownerDocument = { querySelector: s => (s === '[aria-modal=true]' ? modal : null) };
    key({ key: 'i', code: 'KeyI' });
    inspect.startInspect(button);
    assert.equal(inspect.Inspect.active, false);
    assert.equal(RollOver.pinned, 0);
    assert.equal(key({ key: 'Escape' }), false, 'Escape belongs to the window');
    modal = null;
    inspect.startInspect(button);
    assert.equal(inspect.Inspect.active, true);
    press(elm({ card: task }));
    await nextTick();
    assert.equal(inspect.Inspect.active, true, 'the next card keeps the mode');
    ItemOut(); // the way a window closes the card when it opens
    await nextTick();
    assert.equal(inspect.Inspect.active, false, 'the mode ends together with its card');
    assert.equal(key({ key: 'Escape' }), false);

    const I = { key: 'i', code: 'KeyI' };
    ItemOver({ currentTarget: elm() }, task);
    key(I);
    assert.ok(RollOver.pinned, 'pinned with the keyboard');
    assert.equal(inspect.Inspect.active, false);
    assert.deepEqual(press(elm({ card: other })), all(false), 'a card pinned with the keyboard does not block clicks');
    digit(1);
    assert.deepEqual(used, ['chores', 'chores'], 'nor the quick slots');
    digit(6, { shiftKey: true });
    assert.equal(toRaw(bars.active.slots[5].item), task);
    key(I);
    assert.equal(RollOver.item, null);
    key(I, elm({ card: other }));
    assert.equal(toRaw(RollOver.item), other, 'the focused element');
    key({ key: 'Escape' });
    key(I);
    assert.equal(inspect.Inspect.active, true);
    key({ key: 'Escape' });
    key({ ...I, ctrlKey: true });
    key(I, { closest: s => (s === inspect.TEXT_FIELDS ? {} : null) });
    assert.equal(inspect.Inspect.active, false);
    assert.equal(key({ key: 'Escape' }), false, 'Escape is free when there is nothing to close');
    ItemOver({ currentTarget: elm() }, task);
    PinItem();
    stop();
    assert.equal(RollOver.pinned, 0, 'nothing stays pinned after another character is loaded');
    assert.deepEqual(Object.keys(listeners), []);

    // --- fast-forward time follows the formula of the game
    assert.equal(time.secondsLeft(3600, 10), 400);
    assert.equal(time.secondsLeft(3600, ''), 400);
    assert.equal(time.secondsLeft(3600, '5'), 900);
    assert.equal(time.secondsLeft(3600, 1), null);
    assert.equal(time.secondsLeft(-5, 10), 0);
    const tr = s => s;
    assert.equal(time.timeLeftText(3600, 10, tr), '6 min 40 s at x10');
    assert.equal(time.timeLeftText(3600, 1.5, tr), '2 h 0 min at x1.5');
    assert.equal(time.timeLeftText(0, 10, tr), '0 s at x10');
    assert.equal(time.timeLeftText(3600, 1, tr), '');

    // --- templates
    const render = (component, props) => { const app = createSSRApp(component, props); app.mixin(globalMixin); return renderToString(app); };
    Game.state.bars.active.setSlot(danger, 2);
    const card = await render(await load('/src/ui/inspect/itemActions.vue'), { item: task });
    assert.equal(card.match(/<small/g).length, 10);
    assert.match(card, /Add to favourites/);
    assert.equal((await render(await load('/src/ui/inspect/itemActions.vue'), { item: item('gold', { type: 'resource' }) })).includes('button'), false);
    const shown = await render(Quickbar, { bars: Game.state.bars });
    assert.match(shown, /clear-mode/);
    Game.state.bars.active.slots.forEach((_, i) => Game.state.bars.active.clear(i));
    assert.match(await render(Quickbar, { bars: Game.state.bars }), /open-help/);

    // --- hiding the whole bar: a browser preference which touches neither the slots nor the settings of the character
    const barView = component => {
        const view = reactive({ ...component.data(), bar: bars.active, emit: (...a) => emitted.push(a) });
        for (const name in component.methods) view[name] = component.methods[name];
        return view;
    };
    const barHtml = component => render(component, { bars });
    const slotIds = () => bars.active.slots.map(s => s.item?.id ?? null);
    const settings = JSON.stringify(Settings);
    emitted.length = used.length = 0;
    let view = barView(Quickbar);
    assert.equal(view.hidden, false, 'shown at first and when storage is blocked');
    let html = await barHtml(Quickbar);
    assert.match(html, /open-help/);
    assert.match(html, /class="toggle-bar"[^>]*aria-expanded="true"[^>]*aria-label="Hide quick slots"[^>]*>\s*Hide\s*</);
    assert.doesNotMatch(html, /[{}]/, 'no markers in the hint');
    view.toggleBar();
    html = await barHtml(Quickbar);
    assert.match(html, /class="toggle-bar"[^>]*aria-expanded="false"[^>]*aria-label="Show quick slots"[^>]*>\s*Show quick slots\s*</);
    assert.equal(html.match(/<button/g).length, 1, 'an empty bar leaves only the button which brings it back');
    assert.doesNotMatch(html, /info-text|quickslot/);
    view.toggleBar();
    assert.match(await barHtml(Quickbar), /open-help/, 'works without storage');

    actions.toggleSlot(task, 1);
    actions.toggleSlot(danger, 2);
    actions.toggleSlot(other, 0);
    const assigned = slotIds();
    assert.deepEqual(assigned.filter(Boolean), ['clean stables', 'danger', 'chores']);
    const prefs = new Map([['save', 'untouched']]);
    globalThis.localStorage.getItem = k => prefs.get(k) ?? null;
    globalThis.localStorage.setItem = (k, v) => prefs.set(k, v);
    view.clearing = true;
    view.toggleBar();
    assert.equal(view.clearing, false, 'taps do not clear slots after the bar is hidden');
    html = await barHtml(Quickbar);
    assert.equal(html.match(/<button/g).length, 1);
    assert.doesNotMatch(html, /quickslot|clear-mode/);
    assert.deepEqual(slotIds(), assigned, 'the slots stay');
    digit(1);
    assert.deepEqual(used, ['clean stables'], 'number keys work while the bar is hidden');
    assert.deepEqual([...prefs], [['save', 'untouched'], ['arcanum.ui.quickbar', 'hidden']]);

    const Reloaded = await load('/src/ui/quickbar.vue?check=reload'); // a new copy of the module, as after a reload
    assert.notEqual(Reloaded, Quickbar);
    view = barView(Reloaded);
    assert.equal(view.hidden, true, 'remembered');
    assert.doesNotMatch(await barHtml(Reloaded), /quickslot/);
    view.toggleBar();
    html = await barHtml(Reloaded);
    assert.equal(html.match(/class="[^"]*\bquickslot\b/g).length, 10);
    assert.match(html, /clear-mode/);
    assert.deepEqual(slotIds(), assigned);
    assert.equal(barView(await load('/src/ui/quickbar.vue?check=shown')).hidden, false);
    assert.deepEqual([...prefs], [['save', 'untouched'], ['arcanum.ui.quickbar', 'shown']]);
    assert.equal(JSON.stringify(Settings), settings);
    assert.deepEqual([emitted, used], [[], ['clean stables']], 'hiding uses nothing');

    const marks = { goals: { includes: () => false }, hobbies: { includes: () => true } };
    Game.state.getData = Game.getData = id => marks[id] ?? { locked: true, canUse: false, running: false, canRun: () => true };
    const running = await render(await load('/src/ui/panes/running.vue'), {
        runner: { actives: [{ ...task, percent: () => 5, name: 'clean' }], max: 1, canGoal: () => true, canPursuit: () => true, baseTask: a => a },
    });
    assert.match(running, />\s*Goal\s*</);
    assert.match(running, />\s*Hobby\s*</);

    // --- the activities window: marks of running and waiting tasks, moves between goals and hobbies
    const named = id => item(id, { name: { toTitleCase: () => id, toString: () => id } });
    const [running1, waiting1, goal1, hobby1] = ['running1', 'waiting1', 'goal1', 'hobby1'].map(named);
    const list = (...items) => ({ items, max: 2, includes: a => items.includes(a), remove: a => items.splice(items.indexOf(a), 1), cycleAdd: a => items.push(a) });
    const runner = Object.assign(Object.create(Runner.prototype), { actives: [running1], waiting: [waiting1], hobbies: list(hobby1), goals: list(goal1), _max: 1 });
    Object.defineProperty(Game, 'runner', { value: runner, configurable: true });
    const Activities = await load('/src/ui/popups/activities.vue');
    const activities = await render(Activities);
    const labels = [...activities.matchAll(/<button[^>]*class="([^"]*mark[^"]*)"([^>]*)>\s*([^<]*?)\s*<\/button>/g)].map(m => m[3] + (/aria-pressed/.test(m[2] + m[0]) ? '' : ' move'));
    assert.deepEqual(labels, ['Hobby', 'Goal', 'Hobby move', 'Goal move', 'Hobby', 'Goal']);
    assert.doesNotMatch(activities, />\s*[GH]\s*</);
    runner.goals.remove(goal1);
    runner.togglePursuit(goal1);
    assert.deepEqual([runner.goals.items, runner.hobbies.items], [[], [hobby1, goal1]], 'a move, as described');
    assert.deepEqual([runner.actives, runner.waiting], [[running1], [waiting1]], 'the task itself is neither started nor stopped');
} finally {
    Object.assign(console, { log, warn });
    await server.close();
}
console.log('OK: quick slots and warnings, hiding the bar, favourites, inspect mode, pinned card, fast-forward time');
