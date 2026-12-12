(function (global) {
'use strict';
function buildWeightedSelection(ratios) {
    const count = Array.isArray(ratios) ? ratios.length : 0;
    if (!count) {
        return null;
    }

    const cumulativeWeights = new Float64Array(count);
    let remainingProbability = 1;
    let totalProbability = 0;

    for (let index = 0; index < count; index++) {
        const ratio = ratios[index];
        const weight = remainingProbability * ratio;
        totalProbability += weight;
        cumulativeWeights[index] = totalProbability;
        remainingProbability *= (1 - ratio);

        if (remainingProbability <= 0) {
            for (let tailIndex = index + 1; tailIndex < count; tailIndex++) {
                cumulativeWeights[tailIndex] = totalProbability;
            }
            break;
        }
    }

    return indexSelection({ cumulativeWeights, totalProbability });
}

function selectWeightedIndex(selection, randomValue) {
    if (!selection || selection.totalProbability <= 0 || randomValue >= selection.totalProbability) {
        return -1;
    }

    const { cumulativeWeights, searchStarts } = selection;
    let low = 0;
    let high = cumulativeWeights.length - 1;
    if (searchStarts) {
        const bucket = Math.min(255, Math.max(0, Math.floor(randomValue * 256)));
        low = searchStarts[bucket];
        if (randomValue < cumulativeWeights[low]) return low;
        high = Math.min(high, searchStarts[bucket + 1]);
        low++;
    }

    while (low < high) {
        const mid = (low + high) >> 1;
        if (randomValue < cumulativeWeights[mid]) {
            high = mid;
        } else {
            low = mid + 1;
        }
    }

    return low;
}

function buildCumulativeSelectionFromProbabilities(probabilities) {
    const count = Array.isArray(probabilities) ? probabilities.length : 0;
    if (!count) {
        return null;
    }

    const cumulativeWeights = new Float64Array(count);
    let totalProbability = 0;
    for (let index = 0; index < count; index++) {
        const probability = probabilities[index];
        if (Number.isFinite(probability) && probability > 0) {
            totalProbability += probability;
        }
        cumulativeWeights[index] = totalProbability;
    }

    if (totalProbability <= 0) {
        return null;
    }

    return indexSelection({ cumulativeWeights, totalProbability });
}

function buildCombinedSimulationSelection(groups) {
    const auraIndices = [];
    const breakthroughIndices = [];
    const probabilities = [];
    let remainingProbability = 1;

    groups.forEach(group => {
        const selection = group?.selection;
        if (!selection || selection.totalProbability <= 0 || remainingProbability <= 0) {
            return;
        }

        let previousCumulative = 0;
        for (let index = 0; index < selection.cumulativeWeights.length; index++) {
            const cumulative = selection.cumulativeWeights[index];
            const localProbability = cumulative - previousCumulative;
            previousCumulative = cumulative;
            const probability = remainingProbability * localProbability;
            if (probability <= 0) {
                continue;
            }

            auraIndices.push(group.auraIndices[index]);
            probabilities.push(probability);
            breakthroughIndices.push(group.breakthroughIndices ? group.breakthroughIndices[index] : -1);
        }

        remainingProbability *= Math.max(0, 1 - selection.totalProbability);
    });

    return {
        auraIndices,
        breakthroughIndices,
        selection: buildCumulativeSelectionFromProbabilities(probabilities)
    };
}


function indexSelection(selection) {
    const weights = selection.cumulativeWeights;
    if (weights.length < 16) return selection;
    const searchStarts = new Uint32Array(257);
    let index = 0;
    for (let bucket = 0; bucket <= 256; bucket++) {
        while (index < weights.length && weights[index] <= bucket / 256) index++;
        searchStarts[bucket] = index;
    }
    selection.searchStarts = searchStarts;
    return selection;
}

const ROLL_LOOKUP_SIZE = 4096;
const ROLL_LOOKUP_FALLBACK = -2;

function buildRollLookup(selection) {
    if (!selection?.searchStarts) return null;
    const weights = selection.cumulativeWeights;
    const lookup = new Int32Array(ROLL_LOOKUP_SIZE);
    let index = 0;
    for (let bucket = 0; bucket < lookup.length; bucket++) {
        const lower = bucket / lookup.length;
        const upper = (bucket + 1) / lookup.length;
        while (index < weights.length && weights[index] <= lower) index++;
        lookup[bucket] = index === weights.length ? -1 : upper <= weights[index] ? index : ROLL_LOOKUP_FALLBACK;
    }
    return lookup;
}

function createRollCursor(batches, sequencePlan = null) {
    const plan = sequencePlan || batches.map((batch, index) => ({ count: batch.count, pattern: [index], prefix: [], startRoll: 0 }));
    let groupIndex = 0;
    let groupRoll = 0;
    let currentRoll = 0;
    let randomBlock = -1;
    let heldChoice = 0;
    const total = plan.reduce((sum, group) => sum + group.count, 0);
    let group = plan[0];
    let prefix = group?.prefix || [];
    let pattern = group?.pattern;
    return {
        get currentRoll() { return currentRoll; },
        get total() { return total; },
        get done() { return currentRoll >= total; },
        next(sampleEntropy) {
            while (group && groupRoll >= group.count) {
                group = plan[++groupIndex];
                groupRoll = 0;
                prefix = group?.prefix || [];
                pattern = group?.pattern;
            }
            if (!group) return -1;
            const roll = (group.startRoll || 0) + groupRoll;
            const entry = roll < prefix.length ? prefix[roll] : pattern[(roll - prefix.length) % pattern.length];
            groupRoll++;
            currentRoll++;
            if (!Array.isArray(entry)) return entry;
            if (group.heldRandomEvery) {
                const block = Math.floor((roll - prefix.length) / group.heldRandomEvery);
                if (block !== randomBlock) {
                    randomBlock = block;
                    heldChoice = Math.min(entry.length - 1, Math.floor(sampleEntropy() * entry.length));
                }
                return entry[heldChoice];
            }
            return entry[Math.min(entry.length - 1, Math.floor(sampleEntropy() * entry.length))];
        }
    };
}

function createRadiantState() {
    return { moons: 0, rewardClaimed: false };
}

function radiantUnlockMask(state) {
    const moons = state.moons;
    return ((moons & 3) === 3 ? 1 : 0)
        | ((moons & 12) === 12 ? 2 : 0)
        | ((moons & 112) === 112 ? 4 : 0);
}

function selectWithLookup(selection, lookup, randomValue) {
    // Bucket boundaries that straddle two outcomes still use the exact cumulative weights.
    const indexed = lookup?.[(randomValue * ROLL_LOOKUP_SIZE) >>> 0];
    return indexed === undefined || indexed === ROLL_LOOKUP_FALLBACK
        ? selectWeightedIndex(selection, randomValue) : indexed;
}

function createRadiantSelector(config, state, sampleEntropy, { deferReward = false } = {}, useLookup = false) {
    const moonBits = [];
    config.moonIndices.forEach((index, moon) => { moonBits[index] = 1 << moon; });
    // Build tables only for moon combinations reached during large simulations.
    const lookups = useLookup ? new Map() : null;
    return batch => {
        if (!deferReward && state.moons === 127 && !state.rewardClaimed) {
            state.rewardClaimed = true;
            return { auraIndex: config.rewardIndex, breakthroughIndex: -1 };
        }
        const combined = batch.radiantSelections[radiantUnlockMask(state)];
        const { selection } = combined;
        let lookup = lookups?.get(selection);
        if (lookups && lookup === undefined) {
            lookup = buildRollLookup(selection);
            lookups.set(selection, lookup);
        }
        const selected = selectWithLookup(selection, lookup, sampleEntropy());
        const auraIndex = selected < 0 ? -1 : combined.auraIndices[selected];
        if (state.moons !== 127 && moonBits[auraIndex]) state.moons |= moonBits[auraIndex];
        return { auraIndex, breakthroughIndex: selected < 0 ? -1 : combined.breakthroughIndices[selected] };
    };
}

function createRunner(batches, winCounts, sampleEntropy, breakthroughCounts = null, sequencePlan = null, radiant = null) {
    const cursor = createRollCursor(batches, sequencePlan);
    const total = cursor.total;
    let currentRoll = 0;
    const useLookup = total >= batches.length * 65536;
    const radiantSelect = radiant ? createRadiantSelector(radiant.config, radiant.state, sampleEntropy, radiant, useLookup) : null;
    let checkpoint = null;
    // Radiant batches choose a distribution as moons unlock. Both modes can reuse the same gear schedule.
    const mappings = radiant ? batches : batches.map(batch => {
        const validIndex = index => Number.isInteger(index) && index >= 0 && index < winCounts.length ? index : -1;
        return {
            selection: batch.combinedSelection.selection,
            lookup: useLookup ? buildRollLookup(batch.combinedSelection.selection) : null,
            wins: batch.winCounts,
            breakthroughs: batch.breakthroughCounts,
            aura: Int32Array.from(batch.combinedSelection.auraIndices, validIndex),
            breakthrough: Int32Array.from(batch.combinedSelection.breakthroughIndices, validIndex)
        };
    });
    const plan = sequencePlan || batches.map((batch, index) => ({ count: batch.count, pattern: [index] }));
    const deterministic = plan.every(group => !group.count
        || [...(group.prefix || []), ...group.pattern].every(Number.isInteger));
    const segments = [];
    if (deterministic) plan.forEach(group => {
        const prefix = group.prefix || [];
        const start = group.startRoll || 0;
        const prefixCount = Math.min(group.count, Math.max(0, prefix.length - start));
        if (prefixCount) segments.push({ count: prefixCount, position: start, pattern: prefix.map(index => mappings[index]) });
        if (group.count > prefixCount) {
            const pattern = group.pattern.map(index => mappings[index]);
            if (pattern.every(entry => entry === pattern[0])) pattern.length = 1;
            segments.push({ count: group.count - prefixCount,
                position: Math.max(0, start - prefix.length) % pattern.length, pattern });
        }
    });
    let segmentIndex = 0;
    let segmentRoll = 0;
    let position = segments[0]?.position || 0;
    return {
        get currentRoll() { return currentRoll; },
        get done() { return currentRoll >= total; },
        get checkpoint() { return checkpoint; },
        runSlice(budgetMs, now) {
            checkpoint = null;
            const deadline = now() + budgetMs;
            do {
                let count = Math.min(4096, total - currentRoll);
                const segment = segments[segmentIndex];
                if (deterministic) count = Math.min(count, segment?.count - segmentRoll || 0);
                const pattern = segment?.pattern;
                const fixedBatch = pattern?.length === 1;
                if (!radiantSelect) {
                    let mapping = pattern?.[0];
                    for (let roll = 0; roll < count; roll++) {
                        if (!fixedBatch) {
                            if (deterministic) {
                                mapping = pattern[position];
                                if (++position === pattern.length) position = 0;
                            } else {
                                mapping = mappings[cursor.next(sampleEntropy)];
                            }
                        }
                        const selected = selectWithLookup(mapping.selection, mapping.lookup, sampleEntropy());
                        if (selected < 0) continue;
                        const auraIndex = mapping.aura[selected];
                        if (auraIndex >= 0) {
                            winCounts[auraIndex]++;
                            mapping.wins[auraIndex]++;
                        }
                        const btIndex = mapping.breakthrough[selected];
                        if (btIndex >= 0) {
                            mapping.breakthroughs[btIndex]++;
                            if (breakthroughCounts) breakthroughCounts[btIndex]++;
                        }
                    }
                } else {
                    for (let roll = 0; roll < count; roll++) {
                        let batch = deterministic ? pattern[position] : batches[cursor.next(sampleEntropy)];
                        if (deterministic && ++position === pattern.length) position = 0;
                        if (!radiant.deferReward && radiant.state.moons === 127 && !radiant.state.rewardClaimed
                            && Number.isInteger(radiant.rewardBatchIndex)) {
                            batch = batches[radiant.rewardBatchIndex];
                        }
                        const previousMoons = radiant.state.moons;
                        const previousReward = radiant.state.rewardClaimed;
                        const { auraIndex, breakthroughIndex } = radiantSelect(batch);
                        if (auraIndex >= 0) {
                            winCounts[auraIndex]++;
                            batch.winCounts[auraIndex]++;
                        }
                        if (breakthroughIndex >= 0) {
                            batch.breakthroughCounts[breakthroughIndex]++;
                            if (breakthroughCounts) breakthroughCounts[breakthroughIndex]++;
                        }
                        if (radiant.checkpoints) {
                            if (!previousReward && radiant.state.rewardClaimed) checkpoint = 'radiant-reward';
                            else if (previousMoons !== 127 && radiant.state.moons === 127) checkpoint = 'radiant-ready';
                            if (checkpoint) {
                                count = roll + 1;
                                break;
                            }
                        }
                    }
                }
                currentRoll += count;
                if (deterministic) {
                    segmentRoll += count;
                    if (segmentRoll === segment?.count) {
                        segmentIndex++;
                        segmentRoll = 0;
                        position = segments[segmentIndex]?.position || 0;
                    }
                }
                if (checkpoint) return currentRoll;
            } while (currentRoll < total && now() < deadline);
            return currentRoll;
        }
    };
}

global.SimulationCore = Object.freeze({ buildWeightedSelection, selectWeightedIndex, buildCumulativeSelectionFromProbabilities, buildCombinedSimulationSelection, createRollCursor, createRunner, createRadiantState, radiantUnlockMask, createRadiantSelector });
})(globalThis);
