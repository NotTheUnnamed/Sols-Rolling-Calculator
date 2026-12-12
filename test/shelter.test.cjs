const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const main = read('scripts/simulator/main.js');
const source = (start, end) => main.slice(main.indexOf(start), main.indexOf(end, main.indexOf(start)));

// Run the simulator's registry and chance rules without the DOM or audio setup.
function shelterRules(unlocked) {
    const context = { shelterUnlocked: unlocked, AURA_BLUEPRINT_SOURCE: [
        { name: 'Common - 2', chance: 1 },
        { name: 'Nothing - 1', chance: 1, nativeBiomes: ['limbo'] },
        { name: 'Concert', chance: 10, concertSong: 'test' }
    ] };
    vm.runInNewContext([
        source('const SHELTER_AURAS =', 'const AURA_BY_NAME ='),
        source('function isAuraNativeTo(', 'function auraMatchesAnyBiome('),
        source('function determineAuraEffectiveChance(', 'function buildComputedAuraEntries('),
        'globalThis.auras = AURA_REGISTRY;'
    ].join('\n'), context);
    return context;
}

test('Shelter music follows the music slider at 45% of the ordinary track level', () => {
    let slider = 0.5;
    const context = { getChannelVolumeMultiplier: () => slider, clamp01: n => Math.min(1, Math.max(0, n)) };
    const assets = vm.runInNewContext([
        source('const biomeAssets =', 'function resolveBiomeAssetKey('),
        source('function computeBackgroundMusicBase(', 'function synchronizeBackgroundRouting('),
        'biomeAssets'
    ].join('\n'), context);
    const volume = track => context.computeEffectiveBackgroundVolume({
        dataset: { volume: '0.10', volumeScale: track.volumeScale?.toString() }
    });
    for (slider of [0, 0.5, 1]) {
        assert.equal(volume(assets.normal), 0.1 * slider);
        assert.equal(volume(assets.shelter), volume(assets.normal) * 0.45);
    }
});

test('only Shelter Equinox requests fullscreen with the longer fade when automatic fullscreen is off', async () => {
    const special = shelterRules(true).auras.find(aura => aura.name.startsWith('Unnamed Needs Equinox')).cutscene;
    const ordinary = 'equinox-cutscene';
    const context = {
        MINIMAL_SIMULATOR: false,
        rollingSettingsPreference: { fullscreenCutscenes: false },
        appState: { videoPlaying: true },
        document: { documentElement: { requestFullscreen() {} } },
        getFullscreenElement: () => null, requestFullscreen: async () => true,
        cutsceneFullscreenDismissed: false, cutsceneFullscreenTransition: null,
        cutsceneFullscreenOwned: false, cutsceneNativeFullscreenVideo: null,
        syncRollingSettingsControls() {}
    };
    vm.runInNewContext([
        source('const SHELTER_EQUINOX_CUTSCENE =', 'const CUTSCENE_PLAY_TIMEOUT_MS'),
        source('function getAuraCutsceneFadeDuration(', 'function startPreparedCutscenePlayback('),
        source('function supportsDocumentFullscreen(', 'async function releaseCutsceneFullscreen(')
    ].join('\n'), context);
    assert.equal(context.getAuraCutsceneFadeDuration(special), 3000);
    assert.equal(context.getAuraCutsceneFadeDuration(ordinary), 1000);
    assert.equal(await context.enterCutsceneFullscreen({ id: special }), true);
    assert.equal(context.rollingSettingsPreference.fullscreenCutscenes, false);
    assert.equal(await context.enterCutsceneFullscreen({ id: ordinary }), false);
    context.cutsceneFullscreenDismissed = true;
    assert.equal(await context.enterCutsceneFullscreen({ id: special }), false);
});

test('the locked Shelter exposes neither its roll pool nor its filter entries', () => {
    const rules = shelterRules(false);
    const locked = { biome: 'shelter', adoSongId: 'test', eventChecker: () => true };
    for (const aura of rules.auras) {
        assert.equal(rules.determineAuraEffectiveChance(aura, locked), Infinity, aura.name);
        assert.equal(rules.isDiscoveredAura(aura), !aura.nativeBiomes?.has('shelter'), aura.name);
    }
});

test('Shelter rolls include the restored auras and Nothing, isolated from other biomes and runes', () => {
    const rules = shelterRules(true);
    const pool = rules.auras.filter(aura => aura.nativeBiomes?.has('shelter'));
    const names = new Set(pool.map(aura => aura.name.split(' - ')[0]));
    for (const name of ['Godslayer', 'Unnamed Needs Equinox RIGHT NOW!!!!!!!!!!!!!', 'Astral : Legendarium', 'Sol']) {
        assert.ok(names.has(name), name);
    }
    const context = { biome: 'shelter', adoSongId: 'test', eventChecker: () => true, adoAuraMultiplier: 1 };
    for (const aura of rules.auras) {
        const allowed = pool.includes(aura) || aura.name === 'Nothing - 1';
        assert.equal(rules.determineAuraEffectiveChance(aura, context), allowed ? aura.chance : Infinity, aura.name);
        if (!pool.includes(aura)) continue;
        for (const biome of ['normal', 'limbo', 'glitch', 'starfall', 'edict']) {
            assert.equal(rules.determineAuraEffectiveChance(aura, { biome, isRoe: true, glitchLikeBiome: true }), Infinity);
        }
    }
});

test('a zero first word can fall on either side of the rarest Shelter threshold', () => {
    const context = { performance };
    vm.runInNewContext(read('scripts/core/utils.js'), context);
    const samples = [0, 0, 0.5, 0, 0.5, 0, 0.25];
    context.randomToolkit.sample = () => samples.shift();
    const threshold = 1 / 2500000000000000000;
    assert.ok(context.drawEntropy() < threshold);
    assert.ok(context.drawEntropy() > threshold);
    assert.equal(context.drawEntropy(), 0.25);
    assert.equal(samples.length, 0);
});
