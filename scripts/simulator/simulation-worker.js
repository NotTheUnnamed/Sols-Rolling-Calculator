'use strict';

const buildQuery = new URL(self.location.href).search;
importScripts(`../core/utils.js${buildQuery}`, `simulation-core.js${buildQuery}`);
let activeRunId = 0;
let cancelRequested = false;
let activeContinuation = null;
let resumeCheckpoint = null;

function closeContinuation() {
    resumeCheckpoint = null;
    if (!activeContinuation) return;
    activeContinuation.port1.close();
    activeContinuation.port2.close();
    activeContinuation = null;
}

self.onmessage = event => {
    const message = event.data || {};
    if (message.type === 'cancel') {
        cancelRequested = true;
        resumeCheckpoint?.();
        return;
    }
    if (message.type === 'resume') {
        resumeCheckpoint?.();
        return;
    }
    if (message.type !== 'start') return;
    closeContinuation();
    const runId = ++activeRunId;
    cancelRequested = false;
    try {
        const auraCount = Number.isFinite(message.auraCount) && message.auraCount > 0
            ? Math.floor(message.auraCount) : 0;
        const progressIntervalMs = Number.isFinite(message.progressIntervalMs) && message.progressIntervalMs > 0
            ? message.progressIntervalMs : 100;
        const batches = message.batches.map(batch => ({
            count: batch.total,
            winCounts: new Float64Array(auraCount),
            breakthroughCounts: new Float64Array(auraCount),
            radiantSelections: batch.radiantSelections,
            combinedSelection: batch.combinedSelection
        }));
        const winCounts = new Float64Array(auraCount);
        const breakthroughCounts = new Float64Array(auraCount);
        const runner = SimulationCore.createRunner(batches, winCounts, drawEntropy, breakthroughCounts, message.sequencePlan, message.radiant);
        const continuation = new MessageChannel();
        activeContinuation = continuation;
        let lastProgressAt = performance.now();
        const processSlice = () => {
            if (runId !== activeRunId) return;
            try {
                if (cancelRequested) {
                    closeContinuation();
                    self.postMessage({ type: 'cancelled', currentRoll: runner.currentRoll, radiantState: message.radiant?.state, winCounts });
                    return;
                }
                runner.runSlice(12, () => performance.now());
                if (runner.checkpoint) {
                    resumeCheckpoint = () => {
                        resumeCheckpoint = null;
                        continuation.port2.postMessage(null);
                    };
                    self.postMessage({ type: runner.checkpoint, currentRoll: runner.currentRoll, radiantState: message.radiant.state, winCounts });
                    return;
                }
                const now = performance.now();
                if (!runner.done) {
                    if (now - lastProgressAt >= progressIntervalMs) {
                        lastProgressAt = now;
                        self.postMessage({ type: 'progress', currentRoll: runner.currentRoll, radiantState: message.radiant?.state, winCounts });
                    }
                    continuation.port2.postMessage(null);
                    return;
                }
                const batchWinCounts = batches.map(batch => batch.winCounts);
                const batchBreakthroughCounts = batches.map(batch => batch.breakthroughCounts);
                closeContinuation();
                self.postMessage({
                    type: 'complete', currentRoll: runner.currentRoll,
                    radiantState: message.radiant?.state,
                    winCounts, breakthroughCounts, batchWinCounts, batchBreakthroughCounts
                }, [winCounts, breakthroughCounts, ...batchWinCounts, ...batchBreakthroughCounts]
                    .map(counts => counts.buffer));
            } catch (error) {
                closeContinuation();
                self.postMessage({ type: 'error', error: error?.message || String(error) });
            }
        };
        continuation.port1.onmessage = processSlice;
        processSlice();
    } catch (error) {
        closeContinuation();
        self.postMessage({ type: 'error', error: error?.message || String(error) });
    }
};
