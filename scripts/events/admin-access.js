(() => {
    'use strict';

    const deadline = Date.parse('2027-01-01T12:00:00+01:00');
    const offerDuration = 2 * 60 * 60 * 1000;
    const storageKey = 'solsRollingCalculator:newYearAdmin2027';
    const dialog = document.getElementById('adminAccess');
    const panel = document.getElementById('biomeBuffs');
    const badge = panel.querySelector('[data-biome-buff="adminAccess"]');
    const tiers = [
        {
            id: 'lowAdmin', name: 'Low Admin', price: '500', tagline: 'A taste of power',
            perks: ['Speed and jump boost', 'Teleport to players', 'Low gravity', 'Admin chat tag'],
            status: 'Turning gravity down to medium-low…'
        },
        {
            id: 'admin', name: 'Admin', price: '1,500', tagline: 'Very good admin privileges',
            perks: ['Everything in Low Admin', 'Fly and noclip', 'Bring and freeze players', 'Server announcements', 'Kick players'],
            status: 'Teaching the floor to look the other way…'
        },
        {
            id: 'megaAdmin', name: 'Mega Admin', price: '3,500', tagline: 'Total control, every command',
            perks: ['Everything in Admin', 'Ban and kick players', 'Make and give auras', 'Control biomes and weather', 'Spawn bosses and events'],
            status: 'Putting the sun on a dimmer switch…'
        }
    ];
    const icon = tier => `files/images/icons/buffs/${tier.id}Buff.webp`;
    const perks = tier => `<span class="admin-perks">${tier.perks.map(text => `<span>${text}</span>`).join('')}</span>`;
    const closeButton = '<button type="button" class="admin-close" aria-label="Close" data-close>X</button>';
    const digits = count => String(Math.floor(Math.random() * 10 ** count)).padStart(count, '0');
    function randomEmail() {
        const pick = options => options[Math.floor(Math.random() * options.length)];
        const name = pick(['heyImAbigBum', 'doorWalker', 'iOwnTheSun', 'letMeCook',
            'trustMyLuck', 'oneMoreRoll', 'floorTester', 'lostMyAura', 'lowGravity']);
        const domain = pick(['hoothoot', 'bonk', 'trustme', 'glitched', 'potato', 'admin', 'common']);
        return `${name}${digits(4)}@${domain}.wow`;
    }

    function readChoice() {
        try { return localStorage.getItem(storageKey) ?? sessionStorage.getItem(storageKey); }
        catch {
            try { return sessionStorage.getItem(storageKey); } catch { return null; }
        }
    }

    function saveChoice(value) {
        try { localStorage.setItem(storageKey, value); }
        catch {
            try { sessionStorage.setItem(storageKey, value); } catch {}
        }
    }

    function equip(tier) {
        panel.dataset.adminTier = tier.id;
        badge.setAttribute('aria-label', tier.name);
        badge.querySelector('img').src = icon(tier);
        badge.querySelector('span').textContent = '∞';
        panel.querySelector('[data-biome-buff-details="adminAccess"]').innerHTML = `
            <strong>${tier.name}</strong>
            <p>${tier.tagline}</p>
            ${perks(tier)}`;
    }

    // Restoring the badge is independent of the shop's closing date.
    const choice = readChoice();
    const savedTier = tiers.find(tier => tier.id === choice);
    if (savedTier) equip(savedTier);
    badge.addEventListener('click', () => {
        if (!panel.dataset.adminTier || dialog.open || Date.now() >= deadline) return;
        install();
    });
    window.addEventListener('storage', event => {
        if (event.key !== storageKey) return;
        const tier = tiers.find(item => item.id === event.newValue);
        if (!tier) return;
        equip(tier);
        syncBiomeBuffs();
        if (dialog.open) dialog.close();
    });

    // The little currency glyph in the reference sits over the first digit.
    const currency = `<svg viewBox="0 0 26 26" class="admin-robux" aria-label="Robux" role="img">
        <path fill="currentColor" d="M11 0h4v5q6-6 10 2-6-3-10 2H9Q7 3 1 7q1-6 10-4Z"/>
        <path fill="none" stroke="currentColor" stroke-width="3.5"
            d="M13 9C7 6 2 9 2 14a11 11 0 0 0 22 0c0-5-5-8-11-5Z"/>
    </svg>`;
    function card(tier) {
        return `<button type="button" class="admin-card admin-frame" data-admin-tier="${tier.id}"
                    aria-labelledby="${tier.id}-name ${tier.id}-price ${tier.id}-buy" aria-describedby="${tier.id}-perks">
            <span class="admin-name" id="${tier.id}-name">${tier.name}</span>
            <span class="admin-tagline">${tier.tagline}</span>
            <span id="${tier.id}-perks">${perks(tier)}</span>
            <span class="admin-price" id="${tier.id}-price">Only ${currency}${tier.price}</span>
            <span class="admin-buy" id="${tier.id}-buy">Buy now</span>
        </button>`;
    }

    function showReceipt(tier) {
        const order = digits(10);
        const time = new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Europe/Oslo' });
        dialog.className = 'admin-checkout';
        dialog.setAttribute('aria-label', 'Admin access receipt');
        dialog.innerHTML = `
            <div class="admin-slip">
                <img src="${icon(tier)}" width="76" height="76" alt="">
                <h2>An Unnamed Bank</h2>
                <div>Sol’s RNG • Admin Store</div>
                <div class="admin-stamp">Approved</div>
                <div class="admin-slip-section">
                    <div>Credit sale <span>#${order}</span></div>
                    <div>${time} CET</div>
                    <div>UnnamedCard <span>•••• •••• •••• ${digits(4)}</span></div>
                    <div>Auth code <span>${digits(6)}</span></div>
                </div>
                <div class="admin-slip-section">
                    <div>1 × ${tier.name} <span>${tier.price}</span></div>
                    <div>Bribery fee <span>0</span></div>
                    <strong>Total <span>${tier.price} Robux</span></strong>
                </div>
                <div class="admin-slip-section">
                    <div class="admin-email">${randomEmail()}</div>
                    <div class="admin-barcode" aria-hidden="true"></div>
                    <b>* UB ${order} *</b>
                </div>
                <p>Badge granted forever.<br>Authority valid in your imagination.</p>
            </div>
            <button type="button" class="admin-buy" data-close>Keep my badge</button>`;
        dialog.querySelector('button').focus({ preventScroll: true });
    }

    function buy(tier) {
        // Commit on click, even if the page reloads during the gag.
        saveChoice(tier.id);
        equip(tier);
        syncBiomeBuffs();
        dialog.dataset.adminTier = tier.id;
        dialog.className = 'admin-pending admin-frame';
        dialog.innerHTML = `${closeButton}
            <h2>Admin access privileges</h2>
            <img src="${icon(tier)}" width="116" height="116" alt="">
            <div role="status">
                <strong>Buying ${tier.name}…</strong>
                <p>${tier.status}</p>
            </div>
            <div class="admin-meter"></div>`;
        const timer = setTimeout(() => showReceipt(tier), 2100);
        dialog.addEventListener('close', () => clearTimeout(timer), { once: true });
    }

    function openShop() {
        if (Date.now() >= deadline || readChoice() || dialog.open) return false;
        dialog.className = 'admin-shop admin-frame';
        dialog.innerHTML = `
            <div class="admin-header">
                <h2 tabindex="-1" autofocus>Admin access privileges</h2>
                <div class="admin-limit">Limited time <time></time></div>
                <p>Get very good admin privileges and run the server your way. Gone when the timer hits zero!</p>
                ${closeButton}
            </div>
            <div class="admin-cards">${tiers.map(card).join('')}</div>
            <button type="button" class="admin-ignore">Ignore</button>`;
        const clock = dialog.querySelector('time');
        const expires = Math.min(Date.now() + offerDuration, deadline);
        function tick() {
            const seconds = Math.ceil((expires - Date.now()) / 1000);
            if (seconds <= 0) return dialog.close();
            const hours = Math.floor(seconds / 3600);
            const minutes = String(Math.floor(seconds / 60) % 60).padStart(2, '0');
            clock.textContent = `${hours}:${minutes}:${String(seconds % 60).padStart(2, '0')}`;
        }
        dialog.showModal();
        saveChoice('seen');
        tick();
        const timer = setInterval(tick, 1000);
        dialog.onclick = event => {
            const button = event.target.closest('button');
            if (!button) return;
            if (button.hasAttribute('data-close')) return dialog.close();
            if (!dialog.classList.contains('admin-shop')) return;
            clearInterval(timer);
            if (Date.now() >= expires) return dialog.close();
            if (button.matches('.admin-ignore')) return install();
            const tier = tiers.find(item => item.id === button.dataset.adminTier);
            if (tier) buy(tier);
        };
        dialog.addEventListener('close', () => {
            clearInterval(timer);
            dialog.onclick = null;
            dialog.replaceChildren();
        }, { once: true });
        return true;
    }

    async function offer() {
        if (Date.now() >= deadline || readChoice()) return;
        // Only the first tab to show the shop can claim this visit.
        const opened = navigator.locks ? await navigator.locks.request(storageKey, openShop) : openShop();
        if (opened) await new Promise(resolve => dialog.addEventListener('close', resolve, { once: true }));
    }

    const errorMessages = tier => [
        ['Admin Access', tier ? `${tier.name} permissions granted. You may now close one window at a time.`
            : 'You ignored the offer. The offer did not ignore you.', 'Fair enough'],
        ['Windows Luck Center', 'Your luck has stopped responding. This is normal.', 'Wait forever'],
        ['Hardware detected', tier ? 'Found new hardware: a badge that opens 30 windows.' : 'Found new hardware: a second Ignore button.', 'Ignore again'],
        ['Sol’s RNG', 'You rolled Common. Would you like to see the 40-minute cutscene?', 'Skip'],
        ['Gravitational error', 'Low gravity has been applied to your frame rate.', 'Put it back'],
        ['Recycle Bin', 'Your best aura is already here. Replace it?', 'Absolutely not'],
        ['Task Manager', 'End task failed. Task has ended Task Manager.', 'Run away'],
        ['System clock', 'The next merchant will arrive yesterday.', 'Set alarm'],
        ['Missing file', 'grass.exe could not be found. Try going outside.', 'Maybe later'],
        ['Admin Abuse', 'You have been kicked by yourself for trying to kick yourself.', 'Appeal'],
        ['Network settings', 'Your pigeon has lost connection to the server.', 'Send another'],
        ['Potion inventory', 'Heavenly Potion II requires two-factor hydration.', 'Drink water'],
        ['Weather service', 'Your request for Glitched has been forwarded to Windy.', 'Sigh'],
        ['Printer error', 'Cannot print aura. Please insert 1,000,000,000 sheets of paper.', 'Use one'],
        ['Important update', 'An update is available for the update that updates your updater.', 'Postpone'],
        ['Rare drop!', 'You found a 1 in 30 pop-up. There are 29 more.', 'Collect'],
        ['Aura storage full', 'One more Common and we will have to rent a warehouse.', 'Stack them'],
        ['An Unnamed Bank', 'Payment declined. You tried to pay with a screenshot of a coin.', 'Crop better'],
        ['Server announcement', 'Nobody is listening. Your announcement was a huge success.', 'Thanks'],
        ['Teleport failed', 'You are already here.', 'Go there'],
        ['Windows Explorer', 'Could not locate the last 8 hours of your life.', 'Keep rolling'],
        ['Ban hammer', 'Handle not included. Please equip a stick.', 'Improvise'],
        ['Emergency broadcast', 'The moon has left the biome. It wants some space.', 'Understandable'],
        ['License agreement', 'By closing this box you agree to open another one.', 'I agree'],
        ['Noclip enabled', 'Your cursor is now inside the wall.', 'Knock twice'],
        ['Spatial distortion', 'Your left glove is on your other left hand.', 'Swap hands'],
        ['Achievement unlocked', tier ? 'You paid for admin and got promoted to IT support.' : 'You have successfully failed to buy admin.', 'Celebrate'],
        ['Boss raid', 'The boss has requested a meeting about your attendance.', 'Call in sick'],
        ['Auto roll', 'Auto roll has enabled auto roll for auto roll.', 'Auto OK'],
        ['Critical success', 'Error reported successfully. Generating another error…', 'Excellent']
    ];
    const windowLimit = 30;
    const titleBar = title => `<header><i aria-hidden="true"></i><span>${title}</span>
        <button type="button" aria-label="Close ${title}">×</button></header>`;

    // Move through a percentage of the free space, so resizing keeps the title bar reachable.
    function positionWindow(popup, x, y) {
        popup.style.left = `${x}%`;
        popup.style.top = `${y}%`;
        popup.style.translate = `-${x}% -${y}%`;
    }

    function enableWindowDragging(desktop) {
        desktop.addEventListener('pointerdown', event => {
            if (!event.isPrimary || event.button !== 0 || event.target.closest('button')) return;
            const popup = event.target.closest('.admin-window');
            if (!popup) return;
            if (desktop.lastElementChild !== popup) desktop.append(popup);
            if (!event.target.closest('header')) return;
            const rect = popup.getBoundingClientRect();
            const grabX = event.clientX - rect.left;
            const grabY = event.clientY - rect.top;
            const percent = (offset, space) => space > 0 ? Math.min(100, Math.max(0, 100 * offset / space)) : 50;
            popup.setPointerCapture(event.pointerId);
            popup.classList.add('is-dragging');
            popup.onpointermove = move => {
                if (move.pointerId !== event.pointerId) return;
                const bounds = desktop.getBoundingClientRect();
                positionWindow(popup,
                    percent(move.clientX - grabX - bounds.left, bounds.width - popup.offsetWidth),
                    percent(move.clientY - grabY - bounds.top, bounds.height - popup.offsetHeight));
            };
            popup.onlostpointercapture = () => {
                popup.classList.remove('is-dragging');
                popup.onpointermove = null;
                popup.onlostpointercapture = null;
            };
        });
    }

    const installSeconds = 19;
    const firstErrorSeconds = 7;

    function startInstallerMusic() {
        updateAuraMusicPlayback();
        const context = resumeAudioEngine();
        let start = context?.currentTime;
        let started = performance.now();
        let skipped = false;
        let fallbackTimer;
        const volume = .22;
        const players = [];
        const sources = [];
        const output = context?.createGain();
        if (output) output.connect(context.destination);

        function updateVolume() {
            const gain = volume * getChannelVolumeMultiplier('music');
            if (output) output.gain.value = gain;
            players.forEach(player => { player.volume = gain; });
        }

        function playFile(url, delay, loop) {
            const player = new Audio(url);
            players.push(player);
            player.loop = loop;
            updateVolume();
            const play = () => {
                const offset = (performance.now() - started) / 1000 - delay;
                if (offset > .05 && player.duration) player.currentTime = offset % player.duration;
                player.play().catch(() => {});
            };
            const wait = delay * 1000 - (performance.now() - started);
            if (wait <= 0) play();
            else fallbackTimer = setTimeout(play, wait);
        }

        async function cue(file, delay, loop, immediate = false) {
            const url = new URL(`files/music/${file}.mp3`, document.baseURI).href;
            const buffer = context && canFetchAudioBufferSource(url) && await loadSoundEffectBuffer(context, url);
            if (!dialog.open || skipped !== immediate) return;
            if (!buffer) return playFile(url, delay, loop);

            // Both cues use the audio clock. Let the intro's impact decay over the first loop.
            const source = context.createBufferSource();
            source.buffer = buffer;
            source.loop = loop;
            source.connect(output);
            const offset = Math.max(0, context.currentTime - start - delay);
            if (!loop && offset >= buffer.duration) return;
            source.start(start + delay, offset % buffer.duration);
            sources.push(source);
        }
        function stopTracks() {
            clearTimeout(fallbackTimer);
            sources.splice(0).forEach(source => source.stop());
            players.splice(0).forEach(player => player.pause());
        }
        updateVolume();
        document.addEventListener('aura-audio-settings-change', updateVolume);
        void cue('3RR0R', 0, false);
        void cue('3RR0R_L00P', installSeconds, true);
        dialog.addEventListener('close', () => {
            document.removeEventListener('aura-audio-settings-change', updateVolume);
            stopTracks();
            output?.disconnect();
            updateAuraMusicPlayback();
        }, { once: true });
        return () => {
            skipped = true;
            stopTracks();
            start = context?.currentTime;
            started = performance.now();
            void cue('3RR0R_L00P', 0, true, true);
        };
    }

    const themes = {
        classic: 15, hazard: 65, terminal: 140, blueprint: 300, frost: 900,
        inferno: 2000, royal: 4800, storm: 11500, cosmos: 25000, seraph: 55000
    };
    const variants = Object.entries({
        dark: 30, big: 50, static: 80, skew: 120, prism: 200, corrupted: 350, singularity: 700,
        ...themes
    });

    const entrances = [
        { min: 55001, motion: 'ascend', duration: 2100, stars: 36 },
        { min: 55000, motion: 'ascend', duration: 1700, stars: 24 },
        { min: 10000, motion: 'vortex', duration: 1050, stars: 12 },
        { min: 2000, motion: 'impact', duration: 680, stars: 0 },
        { min: 500, motion: 'rift', duration: 480 },
        { min: 120, motion: 'flip', duration: 300 },
        { min: 50, motion: 'pop', duration: 180 },
        { min: 2, motion: 'blink', duration: 95 }
    ];

    function createBurst(popup, { motion, duration, stars }) {
        const desktop = popup.parentElement;
        const area = desktop.getBoundingClientRect();
        const rect = popup.getBoundingClientRect();
        const burst = document.createElement('div');
        burst.className = 'admin-burst';
        burst.setAttribute('aria-hidden', 'true');
        burst.style.left = `${rect.left - area.left + rect.width / 2}px`;
        burst.style.top = `${rect.top - area.top + rect.height / 2}px`;
        burst.style.setProperty('--duration', `${duration}ms`);
        burst.style.setProperty('--light', getComputedStyle(popup).getPropertyValue('--light') || '#78deff');
        if (stars) {
            const halo = motion === 'ascend';
            burst.classList.add(halo ? 'admin-burst--halo' : 'admin-burst--orbit');
            for (let i = 0; i < stars; i++) {
                const star = document.createElement('i');
                star.style.setProperty('--angle', `${360 * i / stars}deg`);
                star.style.setProperty('--reach', `${(i % 3 + 3) * (halo ? 180 : 120)}%`);
                burst.append(star);
            }
        }
        desktop.insertBefore(burst, popup);
        return burst;
    }

    function animateArrival(popup, rarity) {
        if (rarity === 1 || isFeatureBootMotionReduced() || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const entrance = entrances.find(stage => rarity >= stage.min);
        const burst = entrance.stars !== undefined ? createBurst(popup, entrance) : null;
        function finish() {
            delete popup.dataset.arrival;
            popup.style.removeProperty('--duration');
            burst?.remove();
            popup.removeEventListener('pointerdown', finish);
        }
        popup.style.setProperty('--duration', `${entrance.duration}ms`);
        popup.dataset.arrival = entrance.motion;
        const animation = popup.getAnimations().find(item => item.animationName === `admin-${entrance.motion}`);
        if (!animation) return finish();
        popup.addEventListener('pointerdown', finish);
        animation.finished.then(finish, finish);
    }

    function install() {
        if (Date.now() >= deadline || (dialog.open && !dialog.classList.contains('admin-shop'))) return;
        const tier = tiers.find(item => item.id === panel.dataset.adminTier);
        const messages = errorMessages(tier);
        const errorSound = new Audio();
        errorSound.preload = 'none';
        errorSound.src = 'files/sounds/other/windowsError.wav';
        errorSound.dataset.volume = '0.2';
        if (isSoundChannelActive('effects')) preloadSoundEffect(errorSound);
        dialog.className = 'admin-desktop';
        dialog.setAttribute('aria-label', 'Admin installer prank');
        dialog.innerHTML = `
            <footer>
                <span>AdminSetup.exe</span>
                <b>Installing…</b>
            </footer>
            <div class="admin-windows">
                <section class="admin-window admin-setup" id="admin-setup">
                    ${titleBar('Totally Legit Admin Setup')}
                    <div class="admin-wizard">
                        <div><strong>Installing Admin.exe</strong><br>${tier
                            ? `Activating your ${tier.name} privileges…`
                            : 'Please wait while Setup ignores your decision.'}</div>
                        <img src="${icon(tier ?? tiers[2])}" alt="" width="54" height="54">
                    </div>
                    <div class="admin-transfer">
                        <strong>Copying files…</strong>
                        <div></div>
                        <progress max="100" value="0" aria-label="Fake installation progress"></progress>
                        <div>Publisher: Some guy in the lobby</div>
                    </div>
                    <div class="admin-actions"><button type="button">Cancel</button></div>
                </section>
            </div>`;
        if (!dialog.open) dialog.showModal();
        const setup = dialog.querySelector('.admin-setup');
        const desktop = dialog.querySelector('.admin-windows');
        positionWindow(setup, 50, 50);
        enableWindowDragging(desktop);
        const status = dialog.querySelector('footer b');
        const task = dialog.querySelector('footer span');
        dialog.focus({ preventScroll: true });

        const files = ['definitely_not_a_virus.exe', 'free_mega_admin_REAL.zip', 'luck_stealer.dll',
            'System32\\common_aura.png', 'uninstall_uninstaller.exe', 'infinite_popups.bat',
            'infinite_popups (1).bat', 'infinite_popups (2).bat', 'Common\\common_final_FINAL.png',
            'your_last_lucky_potion.tmp', 'admin_permissions_denied.dll', 'end_of_the_world.exe'];
        const file = setup.querySelector('.admin-transfer div');
        const progress = setup.querySelector('progress');
        let serial = 0;
        let count = 0;
        let spawnTimer;
        function updateCount() {
            status.textContent = `${count} / ${windowLimit} windows`;
        }
        function populate() {
            if (count >= windowLimit) return;
            const [title, message, action] = messages[serial % messages.length];
            const popup = document.createElement('section');
            popup.className = 'admin-window admin-error';
            let rarity = 1;
            let art = '';
            for (const [name, odds] of variants) {
                if (Math.random() >= 1 / odds) continue;
                rarity *= odds;
                popup.classList.add(`admin-error--${name}`);
                if (name in themes) art += `<div class="admin-art admin-art--${name}" aria-hidden="true"></div>`;
            }
            if (art) popup.classList.add('admin-themed');
            positionWindow(popup, Math.random() * 100, Math.random() * 100);
            const symbol = ['×', '!', '?', '×', 'i'][serial % 5];
            popup.innerHTML = `${titleBar(title)}
                <div class="admin-error-body">${art}
                    <div class="admin-message"><i aria-hidden="true" data-symbol="${symbol}">${symbol}</i><span>${message}</span></div>
                    <div class="admin-actions"><button type="button">${action}</button></div>
                </div>`;
            desktop.append(popup);
            animateArrival(popup, rarity);
            playSoundEffect(errorSound, 'effects');
            serial++;
            count++;
            updateCount();
            if (count === windowLimit) clearInterval(spawnTimer);
        }
        function dismiss(popup) {
            const focused = popup.contains(document.activeElement);
            popup.remove();
            if (focused) dialog.focus({ preventScroll: true });
            if (count === windowLimit) spawnTimer = setInterval(populate, 100);
            count--;
            updateCount();
        }
        function startErrors() {
            if (serial) return;
            populate();
            spawnTimer = setInterval(populate, 100);
        }
        function finishSetup(skip = false) {
            clearTimeout(firstError);
            clearTimeout(complete);
            clearInterval(progressTimer);
            setup.remove();
            dialog.focus({ preventScroll: true });
            task.textContent = 'Admin.exe';
            if (skip) skipIntro();
            startErrors();
        }
        desktop.onclick = event => {
            const popup = event.target.closest('button')?.closest('.admin-window');
            if (popup === setup) finishSetup(true);
            else if (popup) dismiss(popup);
        };
        function dismissTopWindow(event) {
            event.preventDefault();
            if (setup.isConnected) finishSetup(true);
            else if (count) dismiss(desktop.querySelectorAll('.admin-error')[count - 1]);
        }
        dialog.oncancel = dismissTopWindow;
        dialog.onkeydown = event => {
            if (event.key === 'Escape' && !event.repeat) dismissTopWindow(event);
        };

        const started = performance.now();
        const skipIntro = startInstallerMusic();
        function advance() {
            const fraction = Math.min(1, (performance.now() - started) / (installSeconds * 1000));
            progress.value = Math.floor(fraction * 100);
            task.textContent = `AdminSetup.exe · ${progress.value}%`;
            file.textContent = `C:\\SolsRNG\\${files[Math.min(files.length - 1, Math.floor(fraction * files.length))]}`;
        }
        const progressTimer = setInterval(advance, 100);
        advance();
        const firstError = setTimeout(startErrors, firstErrorSeconds * 1000);
        const complete = setTimeout(finishSetup, installSeconds * 1000);
        const expiryTimer = setInterval(() => {
            if (Date.now() >= deadline) dialog.close();
        }, 1000);
        dialog.addEventListener('close', () => {
            clearTimeout(firstError);
            clearTimeout(complete);
            clearInterval(progressTimer);
            clearInterval(spawnTimer);
            clearInterval(expiryTimer);
            dialog.oncancel = null;
            dialog.onkeydown = null;
            dialog.replaceChildren();
        }, { once: true });
    }

    globalThis.AdminAccess = Object.freeze({
        offer,
        get installing() { return dialog.open && dialog.classList.contains('admin-desktop'); },
        onRemovedRoll() {
            if (!dialog.open) install();
        }
    });
})();
