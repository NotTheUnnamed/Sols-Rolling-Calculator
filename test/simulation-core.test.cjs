const test = require('node:test');
const assert = require('node:assert/strict');
require('../scripts/simulator/simulation-core.js');
const core = globalThis.SimulationCore;

// Compare the large-run lookup tables against the single-roll path, including
// exact probability boundaries and a checkpoint in the middle of a gear cycle.
function simulate({ fast, randomGear, radiant, deferReward }) {
    const config = { moonIndices: [0, 1, 2, 3, 4, 5, 6], rewardIndex: 32 };
    const state = core.createRadiantState();
    const counts = () => new Float64Array(33);
    const wins = counts(), breakthroughs = counts(), checkpoints = [];
    const batches = [0, 1, 2].map(index => {
        const radiantSelections = Array.from({ length: 8 }, (_, mask) => {
            const auraIndices = Array.from({ length: 32 }, (_, i) => (i + mask + index) % 32);
            return {
                selection: core.buildCumulativeSelectionFromProbabilities(auraIndices.map(i => (i + 1) / 600)),
                auraIndices,
                breakthroughIndices: auraIndices.map(i => i % 3 ? -1 : i)
            };
        });
        return { radiantSelections, combinedSelection: radiantSelections[0], winCounts: counts(), breakthroughCounts: counts() };
    });
    const plan = [{ count: 200000, startRoll: 1, prefix: [1, 0, 1], heldRandomEvery: 10,
        pattern: randomGear ? [[0, 1], 1, [1, 0]] : [0, 1, 0] }];
    const samples = [0, 1 / 600, 1 / 4096, 0.5, 1 - Number.EPSILON];
    let seed = 3, draws = 0;
    const sample = () => samples[draws++] ?? ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    const settings = radiant ? { config, state, checkpoints: true, deferReward, rewardBatchIndex: 2 } : null;
    if (fast) {
        const runner = core.createRunner(batches, wins, sample, breakthroughs, plan, settings);
        while (!runner.done) {
            runner.runSlice(0, () => 0);
            if (runner.checkpoint) checkpoints.push([runner.currentRoll, runner.checkpoint]);
        }
    } else {
        const cursor = core.createRollCursor(batches, plan);
        const select = radiant && core.createRadiantSelector(config, state, sample, settings);
        while (!cursor.done) {
            let batch = batches[cursor.next(sample)];
            const ready = state.moons === 127;
            const reward = ready && !state.rewardClaimed && !deferReward;
            if (reward) batch = batches[settings.rewardBatchIndex];
            const { selection, auraIndices, breakthroughIndices } = batch.combinedSelection;
            const i = radiant ? -1 : core.selectWeightedIndex(selection, sample());
            const result = radiant ? select(batch) : { auraIndex: auraIndices[i], breakthroughIndex: breakthroughIndices[i] };
            const { auraIndex, breakthroughIndex } = result;
            if (auraIndex >= 0) { wins[auraIndex]++; batch.winCounts[auraIndex]++; }
            if (breakthroughIndex >= 0) { breakthroughs[breakthroughIndex]++; batch.breakthroughCounts[breakthroughIndex]++; }
            if (!ready && state.moons === 127) checkpoints.push([cursor.currentRoll, 'radiant-ready']);
            if (reward) checkpoints.push([cursor.currentRoll, 'radiant-reward']);
        }
    }
    return { draws, wins, breakthroughs, checkpoints, state, perBatch: batches.map(b => [b.winCounts, b.breakthroughCounts]) };
}

for (const [scenario, options] of [
    ['a fixed gear cycle', {}],
    ['Radiant Forest rewards', { radiant: true }],
    ['random gear with a deferred Radiant Forest reward', { radiant: true, randomGear: true, deferReward: true }]
]) {
    test(`bulk and individual rolls agree for ${scenario}`, () => {
        assert.deepEqual(simulate({ ...options, fast: true }), simulate(options));
    });
}
