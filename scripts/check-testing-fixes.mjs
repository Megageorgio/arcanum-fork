// Run with node scripts/check-testing-fixes.mjs. Regression checks for docs/testing-audit-ru.md, no browser or network.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import vue from '@vitejs/plugin-vue';

const root = path.resolve(import.meta.dirname, '..');
const src = dir => path.join(root, 'src', dir);

// --- data: ids that silently do nothing when misspelled
const files = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const file = path.join(dir, e.name);
    return e.isDirectory() ? files(file) : file.endsWith('.json') ? [file] : [];
});
const items = [];
for (const file of files(path.join(root, 'data'))) {
    const json = JSON.parse(fs.readFileSync(file, 'utf8'));
    const lists = Array.isArray(json) ? [json] : Object.values(json.data ?? json).filter(Array.isArray);
    for (const list of lists) items.push(...list.filter(it => it?.id));
}
const byId = new Map(items.map(it => [it.id, it]));
const states = JSON.parse(fs.readFileSync(path.join(root, 'data/states.json'), 'utf8'));
// Protection is compared with the kind and tags of a state, never with its id.
const deadKeys = new Set(states.filter(s => s.kind && s.kind !== s.id && !s.tags.split(',').includes(`t_${s.id}`)).map(s => s.id));
assert.ok(deadKeys.has('paralyze'));
const keys = v => (typeof v === 'string' ? v.split(',') : Object.keys(v ?? {})).map(k => k.trim());
for (const it of items) {
    for (const key of [...keys(it.negate), ...keys(it.immune)]) assert.ok(!deadKeys.has(key), `${it.id}: protection key "${key}" never matches`);
}
// salamander is a known unresolved case, see the report.
for (const it of items.filter(it => typeof it.spells === 'string' && it.id !== 'salamander')) {
    for (const id of it.spells.split(',')) assert.ok(byId.has(id.trim()), `${it.id}: unknown spell "${id}"`);
}
for (const id of Object.keys(byId.get('releasetrappedsoul').result)) assert.ok(byId.has(id), `releasetrappedsoul: unknown result "${id}"`);

// --- code
const storage = new Map([['arcanum.ui.language', 'ru']]);
globalThis.localStorage = { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)) };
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
    const load = file => server.ssrLoadModule(file);
    const Game = (await load('/src/game.js')).default;
    const GData = (await load('/src/items/gdata.js')).default;

    // search: special characters are literal, "|" still separates alternatives, Russian names match.
    const { searchRegex, matchesDisplayName } = await load('/src/util/search.js');
    assert.ok(searchRegex('(').test('a (b)'));
    assert.ok(!searchRegex('a.c').test('abc'));
    assert.ok(searchRegex('fire|water').test('Water rune'));
    assert.ok(matchesDisplayName({ name: 'clean stables' }, 'конюшни чист'));
    assert.ok(!matchesDisplayName({ name: 'clean stables' }, 'золото'));
    assert.ok(!matchesDisplayName({}, 'золото'));

    const Explore = (await load('/src/composites/explore.js')).default;
    const check = { exhausted: true, player: { defeators: [null, { max: 10, valueOf: () => 1 }] } };
    const canContinue = () => Explore.prototype.canContinue.call(check, { getData: () => undefined }, { run: { absent: 1 } });
    assert.equal(canContinue(), false);
    check.player.defeators = [null];
    assert.equal(canContinue(), true);
    assert.equal(check.exhausted, false);

    // settings: editing a sub-object must not change the defaults.
    const Settings = (await load('/src/modules/settings.js')).default;
    Settings.setSettings({});
    Settings.setSubVar('saves', 'autosave', false);
    Settings.setSettings({});
    assert.equal(Settings.getSubVar('saves', 'autosave'), true);

    // locks: removing an item releases exactly as many locks as it held.
    const target = { locks: 3 };
    const holder = { value: { base: 2, valueOf() { return this.base; } }, lock: target, remove(amt) { this.value.base -= amt; } };
    const game = { ...Object.fromEntries(['remove', 'lock', 'unlock'].map(k => [k, Game[k]])) };
    const deltas = [];
    holder.mod = { gold: 1 };
    game.applyMods = (_, n) => deltas.push(n);
    game.remove(holder, holder.value);
    assert.equal(target.locks, 1);
    assert.equal(deltas[0], -2);
    game.remove(holder, holder.value);
    assert.equal(target.locks, 1);

    // resurrection: the minion chosen by the player comes first, the choice is used once.
    const minions = ['a', 'b', 'c'].map(id => ({ id, alive: false, hp: { max: 10 }, barrier: { max: 0 } }));
    minions.rezTargets = ['b'];
    const revived = [];
    minions.setActive = m => { m.alive = true; revived.push(m.id); };
    const spell = Object.assign(new GData({ id: 'check_rez', repeat: true }), { resurrect: { count: 1 }, canRez: () => true });
    const context = { getData: () => minions, applyMods() {} };
    spell.changed(context, 1);
    spell.changed(context, 1);
    assert.deepEqual(revived, ['b', 'a']);

    // profile: a dismissed wizard is deleted, unless another slot uses the same save.
    const { Persist } = await load('/src/modules/persist/persist.js');
    const Profile = (await load('/src/modules/profile.js')).default;
    const deleted = [];
    Persist.deleteChar = async id => { deleted.push(id); };
    const Hall = (await load('/src/modules/hall.js')).default;
    const hall = Object.create(Hall.prototype);
    hall._chars = [{ pid: 'one' }, { pid: 'two' }, { pid: 'two' }, { pid: 'me' }];
    hall.curId = 'me';
    Profile.hall = hall;
    Profile.saveHall = async () => {};
    Profile.dismiss(0);
    Profile.dismiss(1);
    assert.deepEqual(deleted, ['one']);
    await Profile.clearActive();
    assert.deepEqual(deleted, ['one', 'me']);
} finally {
    Object.assign(console, { log, warn });
    await server.close();
}
console.log('OK: data ids, search, exploration, settings defaults, locks, resurrection, profile deletion');
