(() => {
    'use strict';

    const winter = EventData.winter27;
    const launcher = document.getElementById('winter-roulette-launcher');
    const dialog = document.getElementById('winter-roulette');
    if (!launcher || !dialog || winter.status !== 'active') return;

    const storageKey = 'solsRollingCalculator:winter2026Snowflakes';
    const collectorKey = storageKey + ':collector';
    const balances = document.querySelectorAll('[data-winter-balance]');
    const rate = dialog.querySelector('.winter-roulette__rate');
    const spin = dialog.querySelector('.winter-roulette__spin');
    const auto = dialog.querySelector('.winter-roulette__auto');
    const rewards = dialog.querySelector('#winter-rewards');
    const tick = new Audio('files/sounds/other/rouletteSpinSFX.m4a?v=2.24.full1');
    tick.dataset.audioChannel = 'effects';
    // The original peaks at 3.6% of full scale. Leave headroom for overlapping tails.
    tick.dataset.gain = '16';
    const tickLeadMs = 95;
    const spinDuration = 3900;
    const cost = winter.spinCost;
    dialog.querySelector('.winter-roulette__cost strong').textContent = `${formatWithCommas(cost)} Snowflakes`;
    const drops = { snowy: [10, 20], aurora: [50, 100] };
    let balance = 0;
    let persistent = true;
    let earningBiome;
    let timer;
    let collecting = false;
    let collectorTimer;
    let collectorRequest;
    let releaseCollector;
    let tabId = Math.random().toString(36).slice(2);
    try {
        // Only a departing owner saves its token, so duplicating a tab cannot copy the live claim.
        tabId = sessionStorage.getItem(collectorKey) || tabId;
        sessionStorage.removeItem(collectorKey);
    } catch {}

    function showBalance() {
        const formatted = formatWithCommas(balance);
        balances.forEach(output => { output.textContent = formatted; });
        globalThis.SnowParticles?.setTrailLength(balance);
        launcher.title = `Winter Roulette · ${formatted} Snowflakes · ${rate.textContent}`;
        launcher.setAttribute('aria-label', launcher.title);
        updateSpinButton();
    }

    function updateSpinButton() {
        const label = dialog.dataset.state === 'result' ? 'Spin again' : 'Spin';
        spin.textContent = spinning ? 'Spinning…' : label;
        spin.disabled = !spinning && (!collecting || balance < cost);
        spin.setAttribute('aria-disabled', String(spinning || spin.disabled));
        const shortfall = Math.max(0, cost - balance);
        dialog.querySelector('.winter-roulette__shortfall').textContent = spin.disabled && collecting
            ? `You need ${shortfall} more Snowflake${shortfall === 1 ? '' : 's'} to spin.` : '';
    }

    function readBalance() {
        if (!persistent) return;
        try {
            const saved = Number(localStorage.getItem(storageKey));
            balance = Number.isSafeInteger(saved) && saved > 0 ? saved : 0;
        } catch { persistent = false; }
    }

    function changeBalance(amount) {
        if (!collecting) return false;
        const change = () => {
            if (!collecting) return false;
            readBalance();
            const allowed = balance + amount >= 0;
            if (allowed) {
                balance += amount;
                try { localStorage.setItem(storageKey, String(balance)); }
                catch { persistent = false; }
            }
            showBalance();
            return allowed;
        };
        return navigator.locks ? navigator.locks.request(storageKey, change) : change();
    }

    const pickupValue = 10;
    globalThis.WinterSnowflakes = Object.freeze({
        pickupValue,
        get canCollect() { return collecting; },
        collect: () => changeBalance(pickupValue)
    });

    function syncEarnings() {
        const biome = collectBiomeSelectionState().primaryBiome;
        if (biome === earningBiome) return;
        earningBiome = biome;
        clearInterval(timer);
        const range = collecting && drops[biome];
        rate.textContent = !collecting ? 'Snowflakes are active in the first simulator tab'
            : range ? `+${range[0]}–${range[1]} every 10s`
            : enabledEvents.has('ado26') ? 'Turn off Ado in Events to earn' : 'Earn in Snowy or Aurora';
        if (range) timer = setInterval(() => changeBalance(randomIntegerBetween(...range)), 10000);
        showBalance();
    }

    function setCollector(active) {
        if (collecting === active) return;
        collecting = active;
        earningBiome = undefined;
        readBalance();
        syncEarnings();
    }

    function reserve(duration) {
        try { localStorage.setItem(collectorKey, JSON.stringify({ tabId, until: Date.now() + duration })); } catch {}
    }

    function claimCollector() {
        clearTimeout(collectorTimer);
        let previous;
        try { previous = JSON.parse(localStorage.getItem(collectorKey)); } catch {}
        const wait = previous?.until - Date.now();
        if (previous?.tabId !== tabId && wait > 0) {
            setCollector(false);
            collectorTimer = setTimeout(requestCollector, wait);
            return;
        }
        setCollector(true);
        if (navigator.locks) {
            // Keep a separate lock for the life of the tab. Backgrounding it must not transfer ownership.
            return new Promise(resolve => { releaseCollector = resolve; });
        }
        // On browsers without Web Locks, expire an abandoned claim after a missed heartbeat.
        reserve(120000);
        collectorTimer = setTimeout(requestCollector, 30000);
    }

    function requestCollector() {
        if (!navigator.locks) return claimCollector();
        collectorRequest = new AbortController();
        navigator.locks.request(collectorKey, { signal: collectorRequest.signal }, claimCollector)
            .catch(error => { if (error.name !== 'AbortError') console.warn('Snowflake collection unavailable.', error); });
    }

    window.addEventListener('pagehide', () => {
        clearTimeout(collectorTimer);
        collectorRequest?.abort();
        if (!collecting) return;
        // Give this tab first refusal on a reload, then allow the next waiting tab to take over.
        try { sessionStorage.setItem(collectorKey, tabId); } catch {}
        reserve(2000);
        setCollector(false);
        releaseCollector?.();
    });
    window.addEventListener('pageshow', event => { if (event.persisted) requestCollector(); });
    window.addEventListener('storage', event => {
        if (event.key === collectorKey && !navigator.locks) {
            requestCollector();
            return;
        }
        if (event.key !== storageKey && event.key !== null) return;
        readBalance();
        showBalance();
    });
    document.addEventListener('DOMContentLoaded', () => {
        readBalance();
        syncEarnings();
        requestCollector();
        document.getElementById('biome-dropdown').addEventListener('change', syncEarnings);
    });

    const slots = winter.roulette;
    const degrees = 360 / slots.length;
    const wheel = dialog.querySelector('.winter-wheel');
    const disc = wheel.querySelector('.winter-wheel__disc');
    const pointer = wheel.querySelector('.winter-wheel__pointer');
    const title = dialog.querySelector('.winter-reward__title');
    const icon = dialog.querySelector('.winter-reward__icon');
    const odds = dialog.querySelector('.winter-roulette__odds');
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const skipMotion = () => reducedMotion.matches || document.body.matches('.reduce-motion, .quality-no-ui-animations, .quality-no-roll-sigil-animations');
    const iconFor = slot => slot.tier ? `files/images/events/winter/${slot.tier}.svg` : getBiomeIconSource('normal');

    for (const [index, slot] of slots.entries()) {
        const slice = document.createElement('span');
        slice.className = 'winter-wheel__slot';
        slice.style.transform = `rotate(${index * degrees}deg)`;
        const image = new Image();
        image.src = iconFor(slot);
        image.alt = '';
        if (slot.tier) image.className = 'winter-star winter-star--' + slot.tier;
        const count = document.createElement('span');
        count.textContent = 'x' + (slot.quantity || 1);
        slice.append(image, count);
        disc.append(slice);
    }
    launcher.querySelector('.winter-launcher__preview').append(wheel.cloneNode(true));
    launcher.hidden = false;

    const prizeNames = [
        'Potion Gift Box [x1]', 'Potion Gift Box [x3]', 'Potion Gift Box [x5]',
        'Rare Potion Gift Box [x1]', 'Rare Potion Gift Box [x3]', 'Random Candy [x1]',
        'Mega Potion Gift Box [x2]', 'Carillon', 'Krampus', 'Mellow',
        'Mega Potion Gift Box [x1]', 'Pole Light Catalyst [x1]'
    ];
    const byChance = slots.map((slot, index) => ({ ...slot, name: prizeNames[index] }))
        .sort((a, b) => b.weight - a.weight);
    for (const slot of byChance) {
        const item = document.createElement('li');
        const name = document.createElement('span');
        name.textContent = slot.aura || slot.name;
        name.dataset.prize = slot.name.split(' ')[0];
        const chance = document.createElement('strong');
        chance.textContent = slot.weight / 10 + '%';
        item.append(name, chance);
        odds.append(item);
    }

    // Equal visual slices use the published draw weights, in thousandths.
    function drawSlot() {
        let ticket = randomIntegerBetween(1, 1000);
        return slots.findIndex(slot => (ticket -= slot.weight) <= 0);
    }

    let angle = 0;
    let frame;
    let spinning = false;
    let pendingReward;
    let autoTimer;

    function scheduleAuto() {
        clearTimeout(autoTimer);
        if (!auto.checked || !dialog.open || rewards.open || spinning || dialog.dataset.state !== 'result') return;
        if (balance < cost) {
            auto.checked = false;
            return;
        }
        autoTimer = setTimeout(startSpin, 1600);
    }

    function setWheel(rotation, deflection) {
        disc.style.transform = `rotate(${-rotation}deg)`;
        pointer.style.transform = `rotate(${deflection}deg)`;
    }

    function reveal(slot) {
        setWheel(angle, 0);
        icon.src = iconFor(slot);
        icon.hidden = false;
        title.innerHTML = slot.aura ? WikiTitles.aura(slot.aura, '', winter.sigilClass) || slot.aura : 'Nothing';
        dialog.dataset.reward = slot.tier || 'nothing';
        dialog.dataset.state = 'result';
        pendingReward = null;
        spinning = false;
        updateSpinButton();
        scheduleAuto();
    }

    async function startSpin() {
        clearTimeout(autoTimer);
        if (!collecting || spinning || !dialog.open || rewards.open) return;
        if (balance < cost) {
            auto.checked = false;
            return;
        }
        spinning = true;
        updateSpinButton();
        if (!await changeBalance(-cost)) {
            spinning = false;
            auto.checked = false;
            updateSpinButton();
            return;
        }
        const index = drawSlot();
        const slot = slots[index];
        pendingReward = slot;
        const startAngle = angle;
        // Leave room on either side of the pointer. The chosen slot always covers it.
        angle = (index * degrees + randomDecimalBetween(-6, 6) + 360) % 360;
        const distance = 720 + (angle - startAngle + 360) % 360;
        const started = performance.now() + tickLeadMs;
        let lastEdge = Math.floor((startAngle + degrees / 2) / degrees);
        let nextEdge = lastEdge + 1;
        let lastTick = 0;
        title.replaceChildren();
        icon.hidden = true;
        dialog.dataset.state = 'spinning';
        if (skipMotion() || !dialog.open) return reveal(slot);

        // Invert the wheel's ease-out curve to find when each divider reaches the pointer.
        function crossingTime(edge) {
            const fraction = ((edge - 0.5) * degrees - startAngle) / distance;
            return fraction > 1 ? Infinity : spinDuration * (1 - Math.sqrt(1 - fraction));
        }

        let nextClick = crossingTime(nextEdge) - tickLeadMs;
        function animate(now) {
            const time = now - started;
            const elapsed = Math.max(0, now - started);
            if (elapsed >= 5100 || skipMotion()) return reveal(slot);
            const t = Math.min(elapsed / spinDuration, 1);
            const rotation = startAngle + distance * (1 - (1 - t) ** 2);
            const edge = Math.floor((rotation + degrees / 2) / degrees);
            if (edge !== lastEdge) {
                lastTick = elapsed;
                lastEdge = edge;
            }
            // Start the entire recording early enough for its impact to land on the divider.
            // A slow frame should never replay a backlog of sounds all at once.
            if (time + 30 >= nextClick) {
                while (nextClick < time - tickLeadMs) nextClick = crossingTime(++nextEdge) - tickLeadMs;
                if (!document.hidden && time + 30 >= nextClick) {
                    const when = (appState.audio.context?.currentTime ?? 0) + Math.max(0, nextClick - time) / 1000;
                    playSoundEffect(tick, 'effects', when);
                    nextClick = crossingTime(++nextEdge) - tickLeadMs;
                }
            }
            // A divider pushes the tip left. The spring can swing back between slower ticks.
            const age = elapsed - lastTick;
            const lean = Math.min(1, Math.max(0, (.76 - t) * 4));
            const kick = 52 * Math.exp(-age / 205) * Math.cos(age / 50);
            setWheel(rotation, lean * 42 + (1 - lean * .83) * kick);
            frame = requestAnimationFrame(animate);
        }
        frame = requestAnimationFrame(animate);
    }

    launcher.addEventListener('click', () => {
        dialog.showModal();
        if (!skipMotion()) preloadSoundEffect(tick);
    });
    dialog.querySelector('.winter-roulette__close').addEventListener('click', () => dialog.close());
    auto.addEventListener('change', scheduleAuto);
    dialog.querySelector('.winter-roulette__chances').addEventListener('click', () => {
        clearTimeout(autoTimer);
        rewards.showModal();
    });
    rewards.querySelector('.winter-roulette__dismiss').addEventListener('click', () => rewards.close());
    rewards.addEventListener('close', scheduleAuto);
    dialog.addEventListener('keydown', event => event.stopPropagation());
    dialog.addEventListener('close', () => {
        auto.checked = false;
        clearTimeout(autoTimer);
        if (rewards.open) rewards.close();
        cancelAnimationFrame(frame);
        // Closing a paid spin early still leaves its reward visible on reopening.
        if (pendingReward) return reveal(pendingReward);
        delete dialog.dataset.state;
        title.replaceChildren();
        icon.hidden = true;
        updateSpinButton();
    });
    spin.addEventListener('click', startSpin);
})();
