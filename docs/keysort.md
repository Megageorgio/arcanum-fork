# `keysort.js`

## Location

`scripts/keySort.js`

## Purpose

This script normalizes JSON key ordering for the project's data files by sorting keys into different tiers and enforcing a consistent order between those tiers. It exists to keep the data directory consistent, easier to review in diffs, and easier to edit by hand.

## Discussion

[Discussion Channel on the Forum](https://discord.com/channels/622495527485046805/1490790413756399746)

This channel serves as a place to discuss the rationale and the individual order the keys are sorted by.

## Tier Meanings

The main categories the script sorts by are intended to group fields by their role in the data:

- `What it is`: identity and presentation fields such as names, titles, descriptive text, and other properties that define what the entry is.
- `Where it belongs`: classification fields such as tags, school, type, slot, group, parent, and similar metadata that place the entry within the game's data structure.
- `How to use it`: requirement and access fields such as prerequisites, limits, cost gating, ownership, repeat rules, and other properties that control when or how the entry can be used.
- `Baseline`: core numeric or persistent values such as stats, level, duration, range, resistances, and other always-on baseline properties.
- `What does it do`: effect and behavior fields such as actions, summons, attacks, loot, conversions, state changes, and triggered behavior definitions.
- `How does it improve`: progression or scaling fields that describe how something gets better, changes over time, or is modified by upgrades or related effects.
- `Top Level properties`: things that only appear at the top of the module file.
- `Misc`: things that appear in json files that do not comform to the usual schema and have completely different parsing, like titles.json.

## What It Does

- Accepts either a single JSON file path or a directory path as its input.
- Defines a mandatory order for all known keys through the `KEY_ORDER` list.
- Rewrites JSON objects so recognized keys appear in consistent order.
- Leaves unrecognized keys in place after the recognized keys. It also lists them in the output, so you can localize them easier.
- When pointed at a directory, it finds every JSON file below that directory and sorts all of them in one pass.

## Typical Usage

The package script is:

```bash
npm run keySort
```

It runs the sorting script, and runs Prettier after, for a complete formatting pass.

The direct script command, directory version:

```bash
node scripts/keySort.js ./data/modules/seasonal
```

And a single file version:

```bash
node scripts/keySort.js ./data/modules/classline/spirit.json
```

After sorting with the direct command, you have to run Prettier manually to finish the process.
