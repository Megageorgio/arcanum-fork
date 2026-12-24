// Run with node scripts/check-flows.mjs. Prices, limits and rates of resources against the real game, no browser or network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import vue from '@vitejs/plugin-vue';
import { createSSRApp } from 'vue';
import { renderToString } from 'vue/server-renderer';

const root = path.resolve(import.meta.dirname, '..');
const src = dir => path.join(root, 'src', dir);
const storage = new Map([['arcanum.ui.language', 'en']]);
globalThis.localStorage = { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)) };
globalThis.window = {
    localStorage: globalThis.localStorage, indexedDB: { open: () => ({}) }, addEventListener() {}, removeEventListener() {},
    // the game reads its data over the network.
    fetch: async url => ({ status: 200, json: async () => JSON.parse(fs.readFileSync(path.join(root, url), 'utf8')) }),
};
const media = { matches: true, addEventListener() {}, removeEventListener() {} };
globalThis.matchMedia = () => media;

const server = await createServer({
    root, configFile: false, appType: 'custom', logLevel: 'error', plugins: [vue()],
    optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, watch: null },
    resolve: { alias: { modules: src('modules'), config: src('config'), data: path.join(root, 'data'), ui: src('ui'), remote: src('remote'), '@': src('') } },
    define: { __DEBUG: false, __CHEATS: false, __DIST: false, __CLOUD: false, __VERSION: '"check"' },
});
const { log, warn } = console;
const quiet = on => Object.assign(console, on ? { log() {}, warn() {} } : { log, warn });
let ticks = 0;
try {
    quiet(true); // the game logs a lot while loading.
    const load = async file => { const m = await server.ssrLoadModule(file); return m.default ?? m; };
    const Game = await load('/src/game.js');
    const Settings = await load('/src/modules/settings.js');
    const Profile = await load('/src/modules/profile.js');
    const RevStat = await load('/src/items/revStat.js');
    const mixin = await load('/src/globalMixin.js');
    const { isFull, shortage, showAmount } = await server.ssrLoadModule('/src/ui/resources/limits.js');
    const { rateSources, showRate } = await server.ssrLoadModule('/src/ui/resources/rates.js');
    const pins = await server.ssrLoadModule('/src/ui/resources/pins.js');

    globalThis.game = Game; // the page has it as a global too.
    Settings.setSettings({});
    Profile.hall = { resources: [], owned: () => false };
    const start = async () => { await Game.load(null, null); assert.ok(Game.loaded); };
    await start();
    const get = id => { const it = Game.getData(id); assert.ok(it, `no data: ${id}`); return it; };
    const unlock = (id, value, max) => {
        const it = get(id);
        it.locked = false;
        if (max != null) it.max.base = max;
        if (value != null) it.value = value;
        return it;
    };
    const near = (a, b, what) => assert.ok(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), `${what}: ${a} instead of ${b}`);

    // --- prices
    const gold = unlock('gold', 12, 30);
    const tooSmall = { missing: 38, limit: { max: 30, needed: 50, below: 20 } };
    assert.deepEqual(shortage(gold, 50), tooSmall);
    assert.deepEqual(shortage(gold, 20), { missing: 8, limit: null });
    assert.equal(shortage(gold, 12), null);
    assert.deepEqual(shortage({ canPay() {}, value: 12, max: null, locked: false }, 50), { missing: 38, limit: null }, 'no limit');
    assert.deepEqual(shortage({ canPay() {}, value: 12, max: NaN, locked: false }, 50), { missing: 38, limit: null }, 'unknown limit');
    // the limit is only told for what the player can see.
    for (const [key, value] of [['locked', true], ['disabled', true], ['locks', 1], ['hide', true]]) {
        const old = gold[key];
        gold[key] = value;
        assert.deepEqual(shortage(gold, 50), { missing: 38, limit: null }, `limit with ${key}`);
        gold[key] = old;
    }
    // fractions: the numbers of one line agree with each other.
    gold.max.base = 30.9;
    assert.deepEqual(shortage(gold, 50).limit, { max: 30, needed: 50, below: 20 });
    gold.max.base = 49.9;
    assert.deepEqual(shortage(gold, 50).limit, { max: 49, needed: 50, below: 1 });
    gold.max.base = 30.25;
    assert.deepEqual(shortage(gold, 40.5).limit, { max: 30.25, needed: 40.5, below: 10.25 });
    gold.max.base = 30;
    assert.equal(showAmount(1234), '1,234');
    assert.equal(showAmount(0.75), '0.75');
    assert.equal(showAmount(1240.5), '1,240.5');
    for (const [have, price] of [[11.99, 12], [0.5, 0.75], [0, 1e9], [49.999, 50]]) {
        gold.value = Math.min(have, 30);
        const { missing } = shortage(gold, price);
        assert.ok(missing > 0 && +gold.value + missing >= price - 1e-6, `${missing} is not enough to pay ${price}`);
    }
    // a reversed resource is paid with what is left until its limit.
    const reversed = Game.state.resources.concat(Game.state.playerStats).find(it => it instanceof RevStat && it.id !== 'space' && it.max);
    const { locked } = reversed;
    reversed.locked = false;
    reversed.max.base = 30;
    reversed.value = 18;
    assert.deepEqual(shortage(reversed, 50), tooSmall);
    assert.equal(shortage(reversed, 12), null);
    assert.equal(reversed.canPay(12), true);
    assert.equal(reversed.canPay(13), false);
    reversed.locked = locked; // it would change other resources below.

    // --- full or not: only when there is no room left, even if the rounded numbers look the same
    gold.value = 30;
    assert.equal(isFull(gold), true);
    gold.value = 29.5;
    assert.equal(isFull(gold), false);
    for (const [value, max, full] of [
        [10.1, 10.9, false], [10.89, 10.9, false], [10.9, 10.9, true], [10, 10.9, false], [9.99, 10, false],
        [0.4, 0.5, false], [0.5, 0.5, true], [0.1 + 0.2, 0.3, true], [0.7 + 0.1, 0.8, true], [12, 10, true], [999999.5, 1e6, false],
    ]) assert.equal(isFull({ value, max }), full, `${value} of ${max}`);
    // the same with a resource of the game, filled by the game.
    gold.max.base = 10.9;
    gold.value = 10.1;
    assert.equal(isFull(gold), false);
    gold.amount(5);
    Game.updateTechTree();
    near(+gold.value, 10.9, 'gold');
    assert.equal(isFull(gold), true);
    gold.max.base = 30;
    assert.equal(isFull({ value: 0, max: 0 }), false);
    assert.equal(isFull({ value: 5, max: null }), false);

    // --- the card of the original example, in the real component
    const render = async (file, props) => {
        const app = createSSRApp(await load(file), props);
        app.mixin(mixin);
        app.config.warnHandler = () => {};
        return (await renderToString(app)).replace(/<!--.*?-->/g, '');
    };
    const text = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const card = async id => text(await render('/src/ui/items/gdata.vue', { item: get(id) }));
    const { ItemOver, ItemOut } = await server.ssrLoadModule('/src/ui/popups/itemPopup.vue');
    gold.value = 12;
    ItemOver({ currentTarget: {} }, get('satchel'));
    assert.match(await card('satchel'), /Short by 38 · limit 30, needed 50 \(below by 20\)/);
    gold.max.base = 30.9;
    assert.match(await card('satchel'), /Short by 38 · limit 30, needed 50 \(below by 20\)/);
    // the limit of an undiscovered resource stays unknown.
    gold.locked = true;
    const undiscovered = await card('satchel');
    assert.match(undiscovered, /Short by 38/);
    assert.doesNotMatch(undiscovered, /limit|needed/);
    gold.locked = false;
    gold.max.base = 60;
    const enough = await card('satchel');
    assert.match(enough, /Short by 38/);
    assert.doesNotMatch(enough, /limit|needed/);
    // modifiers of the price are included.
    const cost = get('satchel').cost.gold;
    const oldBase = cost.base;
    cost.base = 40;
    assert.match(await card('satchel'), /Short by 28/);
    cost.base = oldBase;
    gold.value = 60;
    assert.doesNotMatch(await card('satchel'), /Short by/);
    ItemOut();
    assert.match(await card('gold'), /· Full/);
    gold.max.base = 60.9;
    gold.value = 60.1;
    assert.doesNotMatch(await card('gold'), /Full/, '60.1 of 60.9 has room left');
    gold.max.base = 60;
    gold.value = 60;

    // --- rates: what the card says against what one real tick does, for every resource at once
    const tracked = () => [...new Set([...Game.state.resources, ...Game.state.playerStats, ...Game.state.stressors])]
        .filter(it => it.id !== 'space' && it.locked === false && !it.disabled);
    const MS = 0.01;
    // gains wait in delta until the next frame, prices are taken at once. Limits are applied later, to the sum.
    const amount = it => +it.value + (+it.delta || 0);
    /** @returns {boolean} false if the game stopped the task instead of running it. */
    const compare = (name, task = null) => {
        Game.updateTechTree();
        const list = tracked();
        const said = list.map(it => rateSources(it).total);
        const before = list.map(amount);
        Game.updateForDelta(MS);
        ticks++;
        if (task && !Game.state.runner.actives.includes(task)) return false;
        const wrong = [];
        list.forEach((it, i) => {
            const real = (amount(it) - before[i]) / (MS / 1000);
            const { min, max } = said[i];
            const room = 1e-3 * Math.max(1, Math.abs(min), Math.abs(max));
            if (real < min - room || real > max + room) wrong.push(`${it.id}: ${real}, card ${min}..${max}`);
        });
        assert.deepEqual(wrong, [], name);
        return true;
    };
    const named = id => rateSources(get(id)).lines.map(l => [l.label ?? l.source.id, l.value.min, l.value.max]);

    compare('new game');
    for (const [id, value] of [['gold', 500], ['research', 500], ['arcana', 5], ['mana', 500], ['stamina', 500], ['hp', 500], ['vigor', 500]]) unlock(id, value, 1000);
    for (const id of ['fire', 'water', 'air', 'earth']) unlock(id, 100, 1000);
    compare('unlocked');

    const study = get('study');
    study.locked = false;
    Game.setTask(study);
    assert.ok(Game.state.runner.actives.includes(study));
    const research = rateSources(get('research'));
    assert.equal(research.lines.find(l => l.source?.id === 'study')?.value.min, +study.effect.research);
    near(rateSources(get('stamina')).expense.min, -study.run.stamina, 'study');
    assert.ok(compare('study', study));

    // the same source can give and take; both sides are kept apart.
    const surrender = get('surrenderflesh');
    surrender.locked = false;
    Game.state.runner.stopAll();
    Game.setTask(surrender);
    assert.ok(compare('surrenderflesh', surrender));
    Game.state.runner.stopAll();
    Game.setTask(get('rest'));
    assert.ok(compare('rest', get('rest')));
    Game.state.runner.stopAll();

    // converters: by tag, by amount, and only while they work.
    const siphon = get('elemsiphon');
    siphon.locked = false;
    siphon.value = 2;
    assert.ok(Game.state.converters.some(it => it.id === 'elemsiphon'));
    near(named('mana').find(l => l[0] === 'elemsiphon')[1], 1, 'elemsiphon');
    compare('elemsiphon');
    get('arcana').value = 0;
    assert.ok(!named('mana').some(l => l[0] === 'elemsiphon'), 'a converter without input is idle');
    compare('elemsiphon without input');
    get('arcana').value = 5;
    siphon.value = 0;

    // lasting effects, regeneration, downtime.
    const player = Game.state.player;
    player.addDot({ id: 'check_dot', name: 'check', duration: 100, effect: { mana: 1.5, stamina: -2 } }, null);
    assert.ok(player.dots.length > 0);
    near(rateSources(get('mana')).lines.find(l => l.source?.id === 'check_dot').value.min, 1.5, 'dot');
    compare('dot');
    player.regen = 3;
    unlock('barrier', 1, 100);
    assert.ok(named('hp').some(l => l[0] === 'regen' && l[1] === 3));
    assert.ok(named('barrier').some(l => l[0] === 'Downtime' && l[1] > 0));
    compare('regeneration and downtime');
    assert.match(await card('mana'), /Total per second \+1\.5 ?\/s.*check \+1\.5/i);

    // hidden and locked sources count, but are never named.
    player.addDot({ id: 'check_hidden', name: 'check hidden', hide: true, duration: 100, effect: { mana: 4 } }, null);
    const mana = rateSources(get('mana'));
    near(mana.total.min, 5.5, 'hidden source');
    near(mana.rest.min, 4, 'hidden source');
    const hiddenCard = await card('mana');
    assert.match(hiddenCard, /Other sources \+4/);
    assert.doesNotMatch(hiddenCard, /check hidden/i);
    compare('hidden source');

    // the same for sources which are blocked, no longer available or not unlocked, however they act.
    const flags = [['locked', true], ['disabled', true], ['locks', 1], ['hide', true]];
    const unnamedWhile = async (source, target, what, word, reasons = flags) => {
        const open = rateSources(target);
        const line = open.lines.find(l => l.source?.id === source.id);
        assert.ok(line, `${what}: ${source.id} is named while it is open`);
        const openRest = open.rest?.min ?? 0;
        for (const [key, value] of reasons) {
            const old = source[key];
            source[key] = value;
            const now = rateSources(target);
            assert.ok(!now.lines.some(l => l.source?.id === source.id), `${what}: named with ${key}`);
            assert.deepEqual([now.total, now.income, now.expense], [open.total, open.income, open.expense], `${what}: sums with ${key}`);
            near(now.rest.min, openRest + line.value.min, `${what}: rest with ${key}`);
            const html = await card(target.id);
            assert.match(html, /Other sources/, `${what}: card with ${key}`);
            assert.doesNotMatch(html, word, `${what}: card with ${key}`);
            source[key] = old;
        }
        assert.deepEqual(rateSources(target), open, `${what}: named again`);
    };
    // a running task, both what it pays and what it gives.
    for (const key of ['locked', 'disabled']) study[key] = false;
    Game.setTask(study);
    assert.ok(Game.state.runner.actives.includes(study));
    await unnamedWhile(study, get('research'), 'task', /\bstudy\b/i);
    await unnamedWhile(study, get('stamina'), 'price of a task', /\bstudy\b/i);
    Game.state.runner.stopAll();
    // a modifier of the rate, applied by the game.
    const scrolls = get('scrolls');
    scrolls.locked = false;
    scrolls.max.base = 50;
    scrolls.amount(7);
    for (let i = 0; i < 3; i++) Game.updateTechTree();
    await unnamedWhile(scrolls, get('research'), 'modifier', /scrolls/i);
    // a converter.
    get('arcana').value = 5;
    siphon.value = 2;
    const siphoned = rateSources(get('mana'));
    for (const [key, value] of [['locks', 1], ['hide', true]]) {
        const old = siphon[key];
        siphon[key] = value;
        const now = rateSources(get('mana'));
        assert.ok(!now.lines.some(l => l.source?.id === 'elemsiphon'), `converter: named with ${key}`);
        assert.deepEqual(now.total, siphoned.total);
        siphon[key] = old;
    }
    siphon.value = 0;
    // an active effect keeps its own name, even if what caused it is not available any more.
    player.addDot({ id: 'check_potion', name: 'check potion', duration: 100, effect: { mana: 2 }, mod: { 'research.rate': 3 } }, study);
    for (const [key, value] of flags) {
        const old = study[key];
        study[key] = value;
        for (const id of ['mana', 'research'])
            assert.ok(rateSources(get(id)).lines.some(l => l.source?.name === 'check potion'), `effect on ${id} with ${key}`);
        study[key] = old;
    }
    compare('blocked sources');
    // the same with every lasting effect of the data which changes a rate.
    let effects = 0;
    for (const it of Object.values(Game.state.items)) {
        for (const dot of [it?.dot, it?.use?.dot]) {
            if (!dot?.mod) continue;
            const old = new Set(player.dots);
            player.addDot(dot, it, 10);
            for (const added of player.dots.filter(d => !old.has(d))) {
                for (const target of tracked()) {
                    const mods = Object.values(target.rate?.mods ?? {}).filter(m => m?.id.startsWith(`${added.id}.`));
                    if (!mods.some(m => Math.abs(m.countBonus) > 1e-6)) continue;
                    assert.ok(added.hide || rateSources(target).lines.some(l => l.source?.id === added.id), `${added.id} on ${target.id}`);
                    effects++;
                }
                player.removeDot(added, null, true);
            }
        }
    }
    assert.ok(effects > 0, 'no effects with a rate');

    // an upgrade which blocks its own group once bought keeps its name, the rest of the group stays unnamed.
    const settle = () => { for (let i = 0; i < 3; i++) Game.updateTechTree(); };
    const lineOf = (source, target) => rateSources(target).lines.find(l => l.source?.id === source.id);
    const [bought, other] = [get('familiartome'), get('familiarcat')];
    const herbs = unlock('herbs', 1, 50);
    for (const it of [bought, other]) {
        it.locked = false;
        assert.deepEqual([it.type, +it.value, it.locks], ['upgrade', 0, 0], it.id);
        assert.ok(Game.state.upgrades.includes(it), it.id);
    }
    const beforeBuying = { scrolls: rateSources(scrolls).total.min, herbs: rateSources(herbs) };
    assert.equal(lineOf(bought, scrolls), undefined, 'not bought yet');
    Game.tryItem(bought);
    settle();
    assert.equal(+bought.value, 1, 'bought');
    assert.ok(bought.locks > 0 && other.locks > 0, 'buying blocks the group');
    const boughtLine = lineOf(bought, scrolls);
    assert.ok(boughtLine, 'a bought upgrade is named');
    near(rateSources(scrolls).total.min, beforeBuying.scrolls + boughtLine.value.min, 'bought upgrade');
    const nameOf = it => new RegExp(it.name.replace(/[^\w ]/g, '.'), 'i');
    assert.match(await card('scrolls'), nameOf(bought));
    const owned = text(await render('/src/ui/panes/allupgrades.vue', {}));
    assert.match(owned, nameOf(bought));
    assert.doesNotMatch(owned, nameOf(other));
    // the other one can't be bought any more and adds nothing.
    Game.tryItem(other);
    settle();
    assert.equal(+other.value, 0);
    assert.equal(lineOf(other, herbs), undefined);
    assert.deepEqual(rateSources(herbs).total, beforeBuying.herbs.total);
    compare('bought upgrade');
    // it is still unnamed if it is hidden, disabled or not unlocked.
    await unnamedWhile(bought, scrolls, 'bought upgrade', nameOf(bought), flags.filter(([key]) => key !== 'locks'));
    // not without the purchase: not enough of it, another type, not one of the player's upgrades.
    const unnamedAs = (source, target, what, change, undo, sameSum = true) => {
        const open = rateSources(target);
        assert.ok(lineOf(source, target), `${what}: named before`);
        change();
        const now = rateSources(target);
        assert.ok(!now.lines.some(l => l.source?.id === source.id), `${what}: named`);
        assert.ok(now.rest, `${what}: counted`);
        if (sameSum) assert.deepEqual(now.total, open.total, `${what}: sum`);
        undo();
        assert.deepEqual(rateSources(target), open, `${what}: named again`);
    };
    const { upgrades, tasks: allTasks } = Game.state;
    unnamedAs(bought, scrolls, 'part of an upgrade', () => { bought.value = 0.5; }, () => { bought.value = 1; }, false);
    unnamedAs(bought, scrolls, 'upgrade of another type', () => { bought.type = 'furniture'; }, () => { bought.type = 'upgrade'; });
    unnamedAs(bought, scrolls, 'upgrade not in the list',
        () => { Game.state.upgrades = upgrades.filter(it => it.id !== bought.id); }, () => { Game.state.upgrades = upgrades; });

    // the same with a task which blocks its own group once completed.
    const [done, unseen] = [get('healthrite'), get('knowledgerite')];
    const life = get('hp');
    const knowledge = get('research');
    for (const it of [done, unseen]) {
        assert.deepEqual([it.type, +it.value, it.locks, +it.max], ['task', 0, 0, 1], it.id);
        assert.ok(allTasks.includes(it), it.id);
    }
    const beforeTask = { life: rateSources(life).total.min, research: rateSources(knowledge).total.min };
    done.locked = false;
    done.exp = +done.length / 2;
    settle();
    assert.equal(+done.value, 0, 'half done');
    assert.equal(lineOf(done, life), undefined, 'not completed yet');
    near(rateSources(life).total.min, beforeTask.life, 'not completed yet');
    done.exp = +done.length; // the game completes it, then starts resting.
    Game.state.runner.stopAll();
    settle();
    assert.equal(+done.value, 1, 'completed');
    assert.ok(done.locks > 0 && unseen.locks > 0, 'completing blocks the group');
    const doneLine = lineOf(done, life);
    assert.ok(doneLine, 'a completed task is named');
    near(rateSources(life).total.min, beforeTask.life + doneLine.value.min, 'completed task');
    assert.match(await card('hp'), nameOf(done));
    // only where it adds something now.
    assert.equal(lineOf(done, scrolls), undefined, 'nothing added');
    assert.doesNotMatch(await card('scrolls'), nameOf(done));
    // the one never seen is neither named nor counted.
    assert.equal(unseen.locked, true);
    assert.equal(+unseen.value, 0);
    assert.equal(lineOf(unseen, knowledge), undefined);
    near(rateSources(knowledge).total.min, beforeTask.research, 'never seen');
    assert.doesNotMatch(await card('research'), nameOf(unseen));
    const possessions = text(await render('/src/ui/panes/allupgrades.vue', {}));
    assert.match(possessions, nameOf(done));
    assert.doesNotMatch(possessions, nameOf(unseen));
    compare('completed task');
    await unnamedWhile(done, life, 'completed task', nameOf(done), flags.filter(([key]) => key !== 'locks'));
    unnamedAs(done, life, 'part of a task', () => { done.value = 0.5; }, () => { done.value = 1; }, false);
    unnamedAs(done, life, 'task of another type', () => { done.type = 'furniture'; }, () => { done.type = 'task'; });
    unnamedAs(done, life, 'morality', () => { done.morality = true; }, () => { done.morality = undefined; });
    const doneMax = done.max.base;
    unnamedAs(done, life, 'task without a limit', () => { done.max.base = 0; }, () => { done.max.base = doneMax; });
    unnamedAs(done, life, 'task not in the list',
        () => { Game.state.tasks = allTasks.filter(it => it.id !== done.id); }, () => { Game.state.tasks = allTasks; });

    // everything else in the data which blocks itself and changes a rate is named once the player has it.
    for (const it of Game.state.resources) if (it.id !== 'space') it.locked = false;
    const blocksItself = it => it.lock && [it.lock].flat().some(id => id === it.id || it.hasTag(id));
    const selfBlocking = { upgrade: new Set(), task: new Set() };
    for (const it of [...upgrades, ...allTasks].filter(v => blocksItself(v) && v.mod && !(v.value > 0) && !v.disabled && !v.hide && !v.morality)) {
        it.locked = false;
        it.locks = 0;
        it.amount(1);
        settle();
        assert.ok(it.value >= 1 && it.locks > 0, `${it.id} blocks itself`);
        for (const target of tracked()) {
            const { rate } = target;
            const adds = m => Math.abs(m.countBonus + (rate.base + rate.mBase) * m.countPct) > 1e-6;
            if (!Object.values(rate?.mods ?? {}).some(m => m?.source?.id === it.id && adds(m))) continue;
            assert.ok(lineOf(it, target), `${it.id} on ${target.id}`);
            selfBlocking[it.type].add(it.id);
        }
    }
    assert.ok(selfBlocking.upgrade.size >= 17, `only ${selfBlocking.upgrade.size} upgrades block themselves`);
    assert.deepEqual([...selfBlocking.task].sort(), ['act_fey', 'ghostrite', 'knowledgerite', 'phylactory', 'unshaped']);
    compare('everything which blocks itself');

    // an encounter works on the player, random amounts are a range.
    const { explore } = Game.state;
    const saved = { running: explore.running, enc: explore.enc };
    explore.running = true;
    explore.enc = get('enc_sandstorm');
    const fromStorm = id => rateSources(get(id)).lines.find(l => l.source?.id === 'enc_sandstorm')?.value;
    assert.deepEqual(fromStorm('hp'), { min: -2, max: -2 });
    assert.deepEqual(fromStorm('weary'), { min: 1, max: 2 });
    assert.ok(!named('barrier').some(l => l[0] === 'Downtime'), 'no downtime during an adventure');
    Object.assign(explore, saved);
    assert.equal(fromStorm('hp'), undefined);

    // everything at once: all resources open, every continuous source of the data in turn.
    for (const it of Game.state.resources.concat(Game.state.playerStats, Game.state.stressors)) {
        if (it.id === 'space') continue;
        it.locked = false;
        if (it.max) it.max.base = 1e6;
        // given by the game, so the modifiers of the resource apply too.
        it.amount(5e3);
    }
    for (let i = 0; i < 3; i++) Game.updateTechTree();
    compare('all resources');
    let tasks = 0;
    for (const task of Game.state.tasks.filter(it => it.perpetual && (it.run || it.effect))) {
        Game.state.runner.stopAll();
        if (task.controller) continue;
        task.locked = false;
        Game.state.runner.actives.splice(0, Infinity, task);
        if (compare(task.id, task)) tasks++;
    }
    Game.state.runner.actives.splice(0);
    assert.ok(tasks > 20, `only ${tasks} tasks`);
    let converters = 0;
    for (const it of Game.state.converters) {
        if (it.convert.singular || it.convert.output.mod) continue;
        it.locked = false;
        const old = +it.value;
        it.value = 2;
        compare(it.id);
        it.value = old;
        converters++;
    }
    assert.ok(converters > 5, `only ${converters} converters`);

    // --- asking for the sources changes nothing
    const snapshot = () => JSON.stringify(Game.state.resources.map(it => [it.id, +it.value, it.locked]));
    const before = snapshot();
    for (const it of tracked()) { rateSources(it); rateSources(it, 3); }
    assert.equal(snapshot(), before);
    // --- shortening the list keeps the sum
    for (const it of tracked()) {
        const { lines, rest, total } = rateSources(it, 1);
        const sum = lines.concat(rest ? { value: rest } : []).reduce((s, l) => s + l.value.min + l.value.max, 0);
        near(sum, total.min + total.max, `sum of ${it.id}`);
    }
    assert.equal(showRate({ min: -1, max: 2 }), '-1 ~ +2');
    assert.equal(showRate({ min: 0.5, max: 0.5 }), '+0.5');

    // --- choices of the player: kept per character, damaged data is ignored
    assert.deepEqual(pins.loadPins('a'), []);
    let mine = [];
    for (const id of ['gold', 'research', 'arcana', 'fire', 'water']) mine = pins.togglePin('a', mine, id);
    assert.deepEqual(mine, ['gold', 'research', 'arcana', 'fire']);
    assert.deepEqual(pins.togglePin('a', mine, 'gold'), ['research', 'arcana', 'fire']);
    pins.setGroupOpen('a', 'basic', false);
    Settings.setSettings(JSON.parse(JSON.stringify(Settings))); // saved and loaded again.
    assert.deepEqual(pins.loadPins('a'), ['research', 'arcana', 'fire']);
    assert.deepEqual(pins.loadPins('b'), []);
    assert.equal(pins.isGroupOpen('a', 'basic'), false);
    assert.equal(pins.isGroupOpen('a', 'other'), true);
    assert.equal(pins.isGroupOpen('b', 'basic'), true);
    for (const bad of [null, 'gold', 5, { gold: true }]) {
        Settings.setSubVar('resPins', 'a', bad);
        assert.deepEqual(pins.loadPins('a'), []);
    }
    Settings.setSubVar('resPins', 'a', ['gold', 'gold', 7, null]);
    assert.deepEqual(pins.loadPins('a'), ['gold']);

    // --- the resource list and the strip of a narrow screen
    const { pid } = Game.state;
    const panel = () => render('/src/ui/panes/resources.vue', { items: Game.state.resources.slice() });
    gold.max.base = 75;
    gold.value = 75;
    pins.togglePin(pid, [], 'gold');
    let html = await panel();
    const strip = html.slice(html.indexOf('res-strip'), html.indexOf('res-list'));
    assert.match(strip, /at-limit[^>]*>75</);
    assert.match(text(strip), /life/i);
    assert.doesNotMatch(text(strip), /research/i);
    assert.match(html.slice(html.indexOf('res-list')), /data-key="gold"[\s\S]*?at-limit[\s\S]*?Full/);
    get('gold').locked = true;
    assert.doesNotMatch(await panel(), /at-limit[^>]*>75</, 'a locked resource is not shown');
    get('gold').locked = false;
    pins.setGroupOpen(pid, gold.group, false);
    assert.doesNotMatch(await panel(), /data-key="gold"/, 'the group stays closed');
    media.matches = false;
    assert.doesNotMatch(await panel(), /res-strip/, 'no strip on a wide screen');
} finally {
    quiet(false);
    await server.close();
}
log(`OK: prices, limits, cards, sources against ${ticks} real ticks, saved choices, resource list and strip`);
