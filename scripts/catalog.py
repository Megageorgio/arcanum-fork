"""Extract candidate display text only. Never modify data/*.json or saved games."""
import argparse
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'
OUT = ROOT / 'src/i18n/ru'
TEXT = set('name desc flavor needtext extdesc modtext verb adj actdesc actname damagedesc warnMsg conditiontext title summonconditiontext bundleName emptyDesc flavor2 start log'.split())
LABELS = set('group school biome slot delivery'.split())
PARTS = ('core', 'world', 'magic')


def load(p):
    return json.loads(p.read_text(encoding='utf-8-sig'))


def strings(obj, key=''):
    if isinstance(obj, dict):
        if 'id' in obj and 'name' not in obj and isinstance(obj['id'], str) and re.fullmatch('[a-zA-Z ]+', obj['id']):
            yield 'label', obj['id']
        for k, val in obj.items():
            yield from strings(val, k)
    elif isinstance(obj, list):
        for val in obj:
            yield from strings(val, key)
    elif isinstance(obj, str) and (key in TEXT or key in LABELS) and re.search('[a-zA-Z]', obj):
        yield key, obj


def part(name):
    if name.startswith('modules/classline/') or name in ('spells', 'classes', 'skills', 'modules/hallgloss'):
        return 'magic'
    if name in ('sections resources player tasks upgrades homes furniture tags states stressors properties potencies equipslots quests events glossaryentries hall'.split()):
        return 'core'
    return 'world'


def catalog():
    manifest = load(DATA / 'modules.json')
    names = manifest['core'] + ['modules/' + n for n in manifest['modules']]
    result = {}
    for name in sorted(names, key=lambda n: (PARTS.index(part(n)), n != 'sections', n != 'resources')):
        for field, en in strings(load(DATA / (name + '.json'))):
            result.setdefault(en, (part(name), name, field))
    return result


def tokens(text):
    return sorted(re.findall(r'%[is]|\{[^{}\n]*\}|</?[A-Za-z][^>]*>|\d+(?:\.\d+)?%?', text))


def check(ru):
    errors = []
    for en, tr in ru.items():
        if not isinstance(tr, str) or not tr.strip() or tokens(en) != tokens(tr):
            errors.append((en, tr))
    if errors:
        raise SystemExit(f'Empty string or altered tokens: {errors[:5]} ({len(errors)} errors)')


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('part', nargs='?', choices=PARTS)
    ap.add_argument('--next', type=int, help='Show next N missing entries grouped by file: number field English')
    ap.add_argument('--apply', type=Path, help='Merge numbered translations: UTF-8 JSON object {"number":"Russian"}')
    ap.add_argument('--strict', action='store_true', help='Fail if any entries missing')
    args = ap.parse_args()
    if (args.next or args.apply) and not args.part:
        ap.error('choose a part')
    all_entries = catalog()
    missing = 0
    for name in ([args.part] if args.part else PARTS):
        source = [en for en, (part_name, _, _) in all_entries.items() if part_name == name]
        dest = OUT / (name + '.json')
        ru = load(dest) if dest.exists() else {}
        if args.apply:
            chunk = load(args.apply)
            if not isinstance(chunk, dict) or not chunk:
                raise SystemExit('Expected {"number": "Russian", ...}')
            by_index = {str(i): en for i, en in enumerate(source, 1)}
            ru.update({by_index[i]: value for i, value in chunk.items()})
        check(ru)
        if args.apply:
            OUT.mkdir(parents=True, exist_ok=True)
            tmp = dest.with_suffix('.tmp')
            tmp.write_text(json.dumps(ru, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
            tmp.replace(dest)
        todo = [(i, en) for i, en in enumerate(source, 1) if en not in ru]
        missing += len(todo)
        print(f'{name}: {len(source)-len(todo)}/{len(source)}, remaining {len(todo)} entries, {sum(len(s.split()) for i,s in todo)} words, stale {len(ru.keys()-set(source))}')
        if args.next:
            last_file = None
            length = 0
            for i, en in todo[:args.next]:
                _, filename, field = all_entries[en]
                if filename != last_file:
                    print(f'[{filename}]')
                    last_file = filename
                print(i, field, en.replace('\n', r'\n'))
                length += len(en)
                if length >= 5900:
                    break
    if args.strict and missing:
        sys.exit(1)


if __name__ == '__main__':
    main()
