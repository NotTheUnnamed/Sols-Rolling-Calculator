(function (global) {
    'use strict';

    const root = new URL('../../', document.currentScript.src);
    const isAppUrl = value => {
        const url = new URL(value, root);
        return url.origin === root.origin && url.pathname.startsWith(root.pathname);
    };

    async function reset() {
        global.SessionReturn?.save();


        if (global.caches) {
            for (const name of await global.caches.keys()) {
                const cache = await global.caches.open(name);
                for (const request of await cache.keys()) {
                    if (isAppUrl(request.url)) await cache.delete(request);
                }
            }
        }
        if (navigator.serviceWorker) {
            const registrations = await navigator.serviceWorker.getRegistrations();
            await Promise.all(registrations.filter(registration => registration.scope === root.href)
                .map(registration => registration.unregister()));
        }


        const reloadAsset = async (url, asText = false) => {
            const controller = new AbortController();
            const timeout = global.setTimeout(() => controller.abort(), 15000);
            try {
                const response = await fetch(url, { cache: 'reload', credentials: 'same-origin', signal: controller.signal });
                if (!response.ok) throw new Error(`Unable to reload ${new URL(url).pathname}.`);
                return await (asText ? response.text() : response.arrayBuffer());
            } finally {
                global.clearTimeout(timeout);
            }
        };


        const entrypoint = document.documentElement.dataset.simulatorMode === 'minimal'
            ? 'rotatosimulator/index.html' : 'index.html';
        const latestHtml = await reloadAsset(new URL(entrypoint, root).href, true);
        const latestDocument = new DOMParser().parseFromString(latestHtml, 'text/html');
        const coreScript = latestDocument.getElementById('simulationCoreScript')?.getAttribute('src');
        const workerQuery = coreScript ? new URL(coreScript, root).search : '';
        const assetSelector = 'script[src], link[rel="stylesheet"][href]';
        const assets = new Set([...document.querySelectorAll(assetSelector)]
            .map(element => element.src || element.href).filter(isAppUrl));
        latestDocument.querySelectorAll(assetSelector).forEach(element => {
            const url = new URL(element.getAttribute('src') || element.getAttribute('href'), root);
            if (isAppUrl(url)) assets.add(url.href);
        });
        ['scripts/simulator/simulation-worker.js', 'scripts/core/utils.js', 'scripts/simulator/simulation-core.js']
            .forEach(path => {
                const url = new URL(path, root);
                url.search = workerQuery;
                assets.add(url.href);
            });
        await Promise.all([...assets].map(url => reloadAsset(url)));

        const freshUrl = new URL(global.location.href);
        freshUrl.searchParams.delete('_app_cache_check');
        freshUrl.searchParams.set('_app_build', String(Date.now()));
        global.location.replace(freshUrl.href);
    }

    const button = document.getElementById('resetAppCacheButton');
    const status = document.getElementById('resetAppCacheStatus');
    button?.addEventListener('click', async () => {
        if (button.disabled) return;
        button.disabled = true;
        button.textContent = 'Clearing Cache…';
        if (resetButton) resetButton.disabled = true;
        if (status) status.textContent = 'Reloading app files. Your saved preferences and session will be kept.';
        try {
            await reset();
        } catch (error) {
            console.warn('Unable to clear the app cache.', error);
            if (status) status.textContent = 'Could not clear the cache. Check your connection and try again. Your saved settings are unchanged.';
            button.disabled = false;
            if (resetButton) resetButton.disabled = false;
            button.textContent = 'Clear Cache';
        }
    });

    const resetButton = document.getElementById('resetDataButton');
    const dialog = document.getElementById('resetDataDialog');
    if (!resetButton || !dialog) return;
    const form = dialog.querySelector('form');
    const confirm = form.querySelector('#confirmDataReset');
    const secret = form.querySelector('input[value="secrets"]');
    const error = form.querySelector('#resetDataError');
    const countdown = dialog.querySelector('#resetCountdown');
    const prefix = 'solsRollingCalculator:';
    const keys = {
        audio: ['audioSettings', 'auraSoundtrackVolume', 'auraVideoVolume'],
        rolling: ['rollingSettings:v1', 'auraFilters', 'auraTierFilters'],
        preferences: ['performanceDefaults:v2', 'auraDirectoryPageSize', 'biomeBackgroundTime'],
        winter: ['winter2026Snowflakes'],
        prompts: ['lastSeenChangelogVersion', 'photosensitivityWarningAcknowledged',
            'hideCyberspaceIllusionaryWarning', 'fullscreenCutscenePrompt:v2.216'],
        secrets: ['unnamedsShelter']
    };
    // These settings share a JSON record in each simulator. Preserve other groups.
    const visualFields = {
        rolling: ['cinematic'],
        preferences: ['glitch', 'reduceMotion', 'qualityPreferences'],
        general: ['selectiveTrueChanceDisplay', 'stickyRollButton']
    };

    function resetSelectedData(storage, groups) {
        function update(key, newValue = null) {
            const oldValue = storage.getItem(key);
            if (oldValue === newValue) return;
            if (newValue === null) storage.removeItem(key);
            else storage.setItem(key, newValue);
            // Browsers deliver this event to other tabs only. Refresh this tab too.
            global.dispatchEvent(new StorageEvent('storage', { key, oldValue, newValue, storageArea: storage }));
        }
        function resetFields(name, fields, { discardUnreadable = false, metadata } = {}) {
            if (!fields.length) return;
            const key = prefix + name;
            const raw = storage.getItem(key);
            if (!raw) return;
            let saved;
            try { saved = JSON.parse(raw); }
            catch {
                if (discardUnreadable) update(key);
                return;
            }
            if (!saved || !fields.some(field => Object.hasOwn(saved, field))) return;
            for (const field of fields) delete saved[field];
            const hasSettings = Object.keys(saved).some(field => field !== metadata);
            update(key, hasSettings ? JSON.stringify(saved) : null);
        }

        for (const group of groups) {
            for (const name of keys[group] || []) update(prefix + name);
        }
        const resetPrompts = groups.includes('prompts');
        if (resetPrompts) update('solsCutsceneWarningDismissed');

        const backgroundFields = [];
        if (groups.includes('general')) backgroundFields.push('allowed');
        if (resetPrompts) backgroundFields.push('suppressPrompt');
        resetFields('backgroundRollingPreference', backgroundFields, { discardUnreadable: true });

        const fields = groups.flatMap(group => visualFields[group] || []);
        for (const name of ['visualSettings', 'potatoVisualSettings']) {
            resetFields(name, fields, { discardUnreadable: groups.includes('preferences'), metadata: 'potatoPresentationVersion' });
        }
    }

    function startReloadCountdown() {
        const delay = 2000;
        const deadline = performance.now() + delay;
        const digits = countdown.querySelector('[role="timer"]');
        const track = countdown.querySelector('.reset-countdown__track');
        let frame;

        function render(remaining) {
            digits.textContent = (remaining / 1000).toFixed(3).padStart(6, '0');
            track.style.setProperty('--remaining', remaining / delay);
        }

        function tick() {
            const remaining = Math.max(0, Math.ceil(deadline - performance.now()));
            render(remaining);
            if (remaining > 0) frame = requestAnimationFrame(tick);
        }

        // Background tabs can pause animation frames. Schedule the reload independently.
        global.setTimeout(() => {
            cancelAnimationFrame(frame);
            render(0);
            global.location.reload();
        }, delay);

        confirm.disabled = true;
        dialog.setAttribute('closedby', 'none');
        dialog.setAttribute('aria-labelledby', 'resetCompleteTitle');
        dialog.setAttribute('aria-describedby', 'resetReloadHint');
        form.hidden = true;
        countdown.hidden = false;
        countdown.querySelector('h2').focus({ preventScroll: true });
        frame = requestAnimationFrame(tick);
    }

    resetButton.addEventListener('click', event => {
        document.fonts?.load('1em "Reset Clock"').catch(() => {});
        form.reset();
        confirm.disabled = true;
        error.hidden = true;
        secret.disabled = !event.shiftKey;
        secret.closest('label').hidden = secret.disabled;
        dialog.showModal();
    });
    form.addEventListener('change', () => {
        confirm.disabled = !form.querySelector('input:enabled:checked');
    });
    // Keep the Preferences overlay underneath this native modal open on Escape.
    dialog.addEventListener('keydown', event => event.stopPropagation());
    dialog.addEventListener('cancel', event => {
        if (!countdown.hidden) event.preventDefault();
    });
    dialog.addEventListener('close', () => {
        secret.disabled = true;
        secret.closest('label').hidden = true;
        form.reset();
        confirm.disabled = true;
        resetButton.focus({ preventScroll: true });
    });
    form.querySelector('#cancelDataReset').addEventListener('click', () => dialog.close());
    form.addEventListener('submit', event => {
        event.preventDefault();
        const groups = new FormData(form).getAll('group');
        if (!dialog.open || form.hidden || confirm.disabled || !groups.length) return;
        try {
            resetSelectedData(global.localStorage, groups);
        } catch (reason) {
            console.warn('Unable to reset saved data.', reason);
            error.textContent = 'Could not finish the reset. Check that this site can access local storage and try again.';
            error.hidden = false;
            return;
        }
        startReloadCountdown();
    });
})(globalThis);
