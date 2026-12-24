import { h, ref } from 'vue';
import { STORAGE_PREFIX } from '../storageScope.js';

// A browser preference only. In particular, do not add fields to a wizard or Hall save.
const preference = STORAGE_PREFIX + 'arcanum.ui.resourceHints';
function initialPreference() {
    try { return globalThis.localStorage?.getItem(preference) !== 'off'; }
    catch { return true; }
}
export const hintsEnabled = ref(initialPreference());
export function setHintsEnabled(on) {
    hintsEnabled.value = !!on;
    try { globalThis.localStorage?.setItem(preference, on ? 'on' : 'off'); }
    catch { /* Private browsing can disable storage. */ }
}

// id, dark- and light-theme ink, outline in a 24×24 grid. One glyph per concept.
const symbols = {
    hp: ['#ff9398', '#9d1c34', 'M12 21 3.8 12.7C-1 7.6 5.7 0 12 6.3 18.3 0 25 7.6 20.2 12.7Z'],
    barrier: ['#76dce8', '#006779', 'M12 2 21 6V12Q20 18 12 22 4 18 3 12V6Z M12 6V17'],
    stamina: ['#ffbf57', '#865100', 'M14 2 4 14H11L10 22 20 9H13Z'],
    vigor: ['#ff9b67', '#a13f08', 'M2 17H22 M6 17A6 6 0 0 1 18 17 M12 3V7 M3 8 5.5 10.5 M21 8 18.5 10.5 M6 21H18'],
    mana: ['#a4baff', '#3046a2', 'M12 2C10 6 4.5 10.5 4.5 14.5A7.5 7.5 0 0 0 19.5 14.5C19.5 10.5 14 6 12 2Z M8.5 14.5Q8.5 17 11 18'],
    gold: ['#f3d577', '#775600', 'M22 12A10 10 0 1 1 2 12 10 10 0 1 1 22 12Z M12 6 16 12 12 18 8 12Z'],
    offlinetime: ['#c2bbdf', '#5a477f', 'M5 3H19 M5 21H19 M6 3V6Q6 9 12 12 18 15 18 18V21 M18 3V6Q18 9 12 12 6 15 6 18V21 M10 17H14'],
    research: ['#89dabd', '#15664a', 'M12 6Q8 3 2 5V19Q8 17 12 20 16 17 22 19V5Q16 3 12 6V20'],
    arcana: ['#d3a8ff', '#793595', 'M12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9Z'],
};

// Only unambiguous resource terms, not substrings (e.g. "golden", "Маналит").
// Resolve common Russian cases without guessing stems. Keep ambiguous English words
// like "life" and "research" for structured labels, not arbitrary prose.
const terms = {
    hp: 'hp health здоровье здоровья здоровью здоровьем',
    barrier: 'barrier барьер барьера барьеру барьером барьере',
    stamina: 'stamina выносливость выносливости выносливостью',
    vigor: 'vigor бодрость бодрости бодростью',
    mana: 'mana мана маны мане ману маной',
    gold: 'gold золото золота золоту золотом золоте',
    arcana: 'arcana аркана арканы аркану арканой',
};
const words = new Map(Object.entries(terms).flatMap(([id, names]) => names.split(' ').map(word => [word, id])));
const labels = new Map([...words, ['life', 'hp'], ['research', 'research'], ['исследования', 'research'],
    ['stored time', 'offlinetime'], ['накопленное время', 'offlinetime']]);
const pattern = new RegExp(`(?<![\\p{L}\\p{N}_])(${[...words.keys()].join('|')})(?![\\p{L}\\p{N}_])`, 'giu');

function ink(id, text, glyph) {
    const [dark, light, path] = symbols[id];
    const icon = glyph ? h('svg', {
        'aria-hidden': 'true', focusable: 'false', viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', 'stroke-width': 1.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    }, [h('path', { d: path })]) : null;
    return h('span', {
        class: ['resource-ink', { 'resource-label': glyph }],
        style: { '--ink-dark': dark, '--ink-light': light },
    }, [icon, text]);
}

// The original strings, punctuation, prices and rates are never regenerated. No HTML injection.
export function ResourceText({ text, resource, label }) {
    if (!hintsEnabled.value || !text || typeof text !== 'string') return text;
    const id = resource || labels.get(label?.trim().toLowerCase());
    if (id && Object.hasOwn(symbols, id)) {
        const colon = label ? text.indexOf(':') : -1;
        return colon < 0 ? ink(id, text, true) : [ink(id, text.slice(0, colon), true), text.slice(colon)];
    }
    if (resource) return text;
    return text.split(pattern).map((part, i) => i % 2 ? ink(words.get(part.toLowerCase()), part, false) : part);
}
ResourceText.props = ['text', 'resource', 'label'];
