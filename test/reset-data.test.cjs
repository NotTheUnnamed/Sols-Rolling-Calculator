const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '../scripts/core/app-cache.js'), 'utf8');
const rules = script.slice(script.indexOf('    const prefix ='), script.indexOf('    resetButton.addEventListener('));
const prefix = 'solsRollingCalculator:';
const visualKeys = ['visualSettings', 'potatoVisualSettings'];

function reset(groups, data) {
    const storage = {
        getItem: key => data.get(key) ?? null,
        setItem: (key, value) => data.set(key, value),
        removeItem: key => data.delete(key)
    };
    const changed = [];
    vm.runInNewContext(rules + '\nresetSelectedData(storage, groups);', {
        storage, groups,
        StorageEvent: class { constructor(type, init) { Object.assign(this, init); } },
        global: { dispatchEvent: event => changed.push(event.key) }
    });
    return changed;
}

test('resetting individual groups preserves the other fields in both simulators', () => {
    const fields = {
        preferences: { qualityPreferences: { removeParticles: true }, glitch: false, reduceMotion: true },
        rolling: { cinematic: false },
        general: { stickyRollButton: false, selectiveTrueChanceDisplay: true }
    };
    const saved = Object.assign({ extra: 'keep' }, ...Object.values(fields));
    for (const [group, removed] of Object.entries(fields)) {
        const data = new Map(visualKeys.map(key => [prefix + key, JSON.stringify(saved)]));
        const expected = { ...saved };
        for (const field of Object.keys(removed)) delete expected[field];
        reset([group], data);
        for (const key of visualKeys) assert.deepEqual(JSON.parse(data.get(prefix + key)), expected);
    }
});

test('multiple groups notify the current page and leave unrelated data and unlocks intact', () => {
    const keep = new Map([
        [prefix + 'recentSession:v1', 'session'], [prefix + 'snowflakeDesign:v1', 'design'],
        [prefix + 'unnamedsShelter', 'true'], [prefix + 'futureSetting', 'keep'], ['otherApp', 'keep']
    ]);
    const data = new Map(keep);
    const audio = ['audioSettings', 'auraSoundtrackVolume', 'auraVideoVolume'];
    const rolling = ['rollingSettings:v1', 'auraFilters', 'auraTierFilters'];
    for (const key of [...audio, ...rolling, 'auraDirectoryPageSize', 'backgroundRollingPreference']) {
        data.set(prefix + key, 'saved');
    }
    data.set('solsCutsceneWarningDismissed', 'true');
    data.set(prefix + 'potatoVisualSettings', JSON.stringify({ potatoPresentationVersion: 2, stickyRollButton: true }));
    const changed = reset(['audio', 'rolling'], data);
    assert.deepEqual(changed.sort(), [...audio, ...rolling].map(key => prefix + key).sort());
    assert.ok(data.has(prefix + 'backgroundRollingPreference'));
    assert.ok(data.has(prefix + 'auraDirectoryPageSize'));
    reset(['preferences', 'general'], data);
    assert.deepEqual(data, keep);
});

test('resetting secrets alone only revokes the unlock', () => {
    const data = new Map([[prefix + 'audioSettings', 'audio'], [prefix + 'visualSettings', 'visual']]);
    const before = new Map(data);
    data.set(prefix + 'unnamedsShelter', 'true');
    reset(['secrets'], data);
    assert.deepEqual(data, before);
});
