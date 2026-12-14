(() => {
    'use strict';

    const portal = document.createElement('button');
    portal.type = 'button';
    portal.className = 'unknown-portal';
    portal.setAttribute('aria-label', '???');
    portal.innerHTML = '<span class="unknown-sigil"></span>';
    const portrait = document.querySelector('.masthead-console__creator-avatar-flip');
    portrait.removeAttribute('aria-hidden');
    portrait.append(portal);

    const dialog = document.getElementById('unknown');
    const instructions = document.getElementById('unknown-instructions');
    const explorationInstructions = instructions.textContent;
    const shelterInstructions = 'Click or press Escape to return to the simulator.';
    const shelterName = "Unnamed's Shelter";
    const view = dialog.querySelector('.unknown__view');
    const world = view.querySelector('.unknown__world');
    const jump = view.querySelector('.unknown__jump');
    const back = view.querySelector('.unknown__back');
    const tilt = view.querySelector('.unknown__tilt');
    const hint = view.querySelector('.unknown__hint');
    const arrival = dialog.querySelector('.unknown__arrival');
    const veil = dialog.querySelector('.unknown__veil');
    const primaryBiome = document.getElementById(BIOME_PRIMARY_SELECT_ID);
    const atmosphere = document.querySelectorAll('.event-atmosphere, #snowField');
    const atmosphereAnchor = document.getElementById('ambientMusic');
    // Original fragments based on the named auras in data/auras/history.json.
    // Each echo is anchored to a landmark in the unmarked scene.
    const scenes = [
        {
            src: 'files/images/backgrounds/unknownCavern.png?v=2',
            start: [0.55, 0.468], target: [1033 / 1729, 553 / 910],
            echoes: [
                [0.222, 0.478, 'Prologue', 'They struck my name from every book. Each night they come back through this wall to borrow my words.'],
                [0.232, 0.813, 'Zilch', 'The upload reached 101%. I counted the tiles again. One of them was breathing.'],
                [0.337, 0.197, 'Unknown', 'The void took my name. I have to remember all six faces at once or I lose my shape.'],
                [0.445, 0.671, 'Dreamscape', 'Day 109. I counted 2,207,568,830 seconds on that road. Here, at last, my feet have stopped.'],
                [0.632, 0.342, 'Dream Catcher', 'That seam opened over our town. A thread of light lifted me out of bed. My pillow must still be warm.'],
                [0.809, 0.767, 'Point : Zero', 'I radioed the Foundation to ask if they could see the arrow too. My feet left the ground before they answered.']
            ]
        },
        {
            src: 'files/images/backgrounds/unknownLedge.png?v=2',
            start: [0.575, 0.34], target: [1275 / 1732, 395 / 908],
            echoes: [
                [0.119, 0.926, 'Illusionary', 'I asked my reflection what my name was. You opened your mouth to answer.'],
                [0.406, 0.79, 'Ruins', 'The spirits of the Sanctuary keep old thoughts in turquoise light. I dipped my hand in and heard my mother humming.'],
                [0.423, 0.252, 'Oppression', 'One stroke of God’s blade sealed every crack in the world. Put your ear to this one. Can you hear a pulse?'],
                [0.595, 0.226, 'Virtual Memory', 'I woke inside the same six walls. You climbed one ledge. Outside, an entire era went by.'],
                [0.713, 0.724, 'Eden', 'Eden used to swallow every trace of us in Limbo. Since its maker vanished, even our footprints stay.'],
                [0.876, 0.387, 'Tree House', 'A tree grew from lost wishes. Even those whose names were forgotten found shelter there. I hear leaves through this wall.']
            ]
        }
    ];
    const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
    const camera = { x: 0, y: 0, toX: 0, toY: 0 };
    let stage = -1, busy = false, still = false;
    let playbackRate = 1;
    let width, height, imageWidth, imageHeight, echoes, pointer, drag, orientation;
    let frame = 0, lastFrame = 0, titleTimer, hintTimer;
    let images = [];

    // All positions are fractions of the uncropped artwork, including after a rotation.
    function pan(x, y, snap = false) {
        camera.toX = clamp(x, width / (2 * imageWidth), 1 - width / (2 * imageWidth));
        camera.toY = clamp(y, height / (2 * imageHeight), 1 - height / (2 * imageHeight));
        if (snap || still) {
            camera.x = camera.toX;
            camera.y = camera.toY;
        }
        if (!frame) frame = requestAnimationFrame(draw);
    }

    function resize() {
        if (!scenes[stage]) return;
        width = view.clientWidth;
        height = view.clientHeight;
        const image = images[stage];
        const scale = Math.max(width / image.naturalWidth * 2.8,
            height / image.naturalHeight * (width < height ? 2.92 : 3.3));
        imageWidth = image.naturalWidth * scale;
        imageHeight = image.naturalHeight * scale;
        world.style.width = imageWidth + 'px';
        world.style.height = imageHeight + 'px';
        // Only measure when the text can reflow, never during a pan.
        for (const echo of echoes) {
            echo.width = echo.words.offsetWidth;
            echo.height = echo.words.offsetHeight;
        }
        orientation = null;
        pan(camera.toX, camera.toY, true);
    }

    function placeFragment(echo, x, y, jumpX, jumpY) {
        const dx = clamp((x - (pointer?.x ?? width / 2)) * .12, -22, 22);
        const dy = clamp((y - (pointer?.y ?? height / 2)) * .09, -12, 12);
        const room = echo.height + 50;
        const below = y < room || (echo.v < .45 && height - y > room);
        const top = below ? 34 + dy : -echo.height - 34 + dy;
        // Keep the jump target clear of the text, especially on landscape phones.
        const inset = echo.width / 2 + 14;
        let center = x + dx;
        if (jumpY > y + top - 18 && jumpY < y + top + echo.height + 18) {
            center = x < jumpX ? Math.min(center, jumpX - inset - 10) : Math.max(center, jumpX + inset + 10);
        }
        center = clamp(center, inset, width - inset);
        echo.words.style.transform = 'translate3d(' + (center - x) + 'px,' + top + 'px,0) translateX(-50%)';
    }

    function draw(now) {
        frame = 0;
        const scene = scenes[stage];
        if (!scene) return;
        const dt = Math.min(40, now - lastFrame);
        lastFrame = now;
        const approach = 1 - Math.exp(-dt / (drag ? 36 : 95));
        camera.x += (camera.toX - camera.x) * approach;
        camera.y += (camera.toY - camera.y) * approach;
        const left = width / 2 - camera.x * imageWidth;
        const top = height / 2 - camera.y * imageHeight;
        world.style.transform = 'translate3d(' + left + 'px,' + top + 'px,0)';

        // A direct hover or tap takes priority over the center of the camera.
        const radius = clamp(Math.min(width, height) * 0.29, 108, 220);
        const distance = (x, y) => {
            if (x < 0 || x > width || y < 0 || y > height) return Infinity;
            if (pointer) {
                const hover = Math.hypot(x - pointer.x, y - pointer.y) - radius * .6;
                if (hover < 0) return hover;
            }
            // A point at an edge can't reach the center when the image hits its pan limit.
            const cx = clamp(x - left, width / 2, imageWidth - width / 2);
            const cy = clamp(y - top, height / 2, imageHeight - height / 2);
            return Math.hypot(left + cx - width / 2, top + cy - height / 2);
        };
        const x = left + scene.target[0] * imageWidth;
        const y = top + scene.target[1] * imageHeight;
        // The site disables button transforms under reduced motion. Translation is layout here.
        jump.style.translate = 'calc(' + x + 'px - 50%) calc(' + y + 'px - 50%)';
        const jumpDistance = distance(x, y);
        let closest = Math.min(radius * .8, jumpDistance);
        let active = null;
        for (const echo of echoes) {
            const d = distance(left + echo.u * imageWidth, top + echo.v * imageHeight);
            if (d < closest) {
                active = echo;
                closest = d;
            }
        }
        jump.classList.toggle('is-near', !active && jumpDistance < radius);
        for (const echo of echoes) echo.node.classList.toggle('is-near', echo === active);
        if (active) placeFragment(active, left + active.u * imageWidth, top + active.v * imageHeight, x, y);
        if (Math.abs(camera.toX - camera.x) * imageWidth + Math.abs(camera.toY - camera.y) * imageHeight > 0.1) {
            frame = requestAnimationFrame(draw);
        }
    }

    function hideTitle() {
        clearTimeout(titleTimer);
        arrival.hidden = true;
        dialog.classList.remove('is-arriving');
    }

    // Reference GIF is 20 fps. The rules split at frame 12, typing overlaps,
    // the completed card holds until frame 94, then accelerates out of view.
    function title(name, description) {
        dialog.setAttribute('aria-label', name);
        for (const [part, text] of [['strong', name], ['span', description]]) {
            const node = arrival.querySelector(part);
            node.textContent = text;
            node.style.setProperty('--letters', text.length);
        }
        arrival.hidden = false;
        dialog.classList.add('is-arriving');
        // Scale the title, its decorative lines and the typing delays together.
        for (const animation of arrival.getAnimations({ subtree: true })) {
            animation.playbackRate = playbackRate;
        }
        titleTimer = setTimeout(() => {
            hideTitle();
            if (stage === scenes.length) finish();
            else showHint();
        }, (still ? 2550 : 5600) / playbackRate);
    }

    function showHint() {
        if (drag || stage !== 0 || hint.hidden) return;
        hint.classList.add('is-visible');
        hintTimer = setTimeout(() => hint.classList.remove('is-visible'), 3600);
    }

    function moveCamera(x, y) {
        hint.hidden = true;
        pan(x, y);
    }

    function prepareScene() {
        const scene = scenes[stage];
        pointer = drag = orientation = null;
        world.replaceChildren(images[stage]);
        echoes = scene.echoes.map(([u, v, aura, text]) => {
            const node = document.createElement('span');
            node.className = 'unknown__echo';
            node.style.left = (u * 100) + '%';
            node.style.top = (v * 100) + '%';
            const words = document.createElement('span');
            const name = document.createElement('strong');
            name.textContent = aura;
            words.append(name, text);
            node.append(words);
            world.append(node);
            return { node, words, u, v };
        });
        [camera.toX, camera.toY] = scene.start;
        resize();
        jump.classList.remove('is-near');
        view.focus({ preventScroll: true });
    }

    function animate(element, keyframes, duration, easing = 'ease-in-out') {
        const animation = element.animate(keyframes, { duration, easing, fill: 'forwards' });
        animation.playbackRate = playbackRate;
        return animation.finished;
    }

    async function cover(next) {
        veil.hidden = false;
        if (still) return animate(veil, { opacity: [0, 1] }, 140);
        if (next === 0) {
            // A narrow rim of light runs just ahead of the black aperture.
            const clipPath = ['circle(0% at var(--origin))', 'circle(150% at var(--origin))'];
            const curve = 'cubic-bezier(.65,0,.21,1)';
            return Promise.all([
                animate(view, { clipPath, backgroundColor: ['#ffe066', '#bdd7f4', '#000'] }, 857, curve),
                animate(veil, { clipPath }, 860, curve)
            ]);
        }
        return Promise.all([
            animate(view, { transform: ['none', 'translateY(8vh) scale(1.17)'] }, 680),
            animate(veil, { transform: ['translateY(108%)', 'translateY(0)'] }, 730, 'cubic-bezier(.67,0,.17,1)')
        ]);
    }

    function resetMotion(element) {
        for (const animation of element.getAnimations()) animation.cancel();
    }

    async function travel(next) {
        if (busy) return;
        busy = true;
        dialog.classList.add('is-moving');
        dialog.classList.toggle('is-rising', next > 0);
        dialog.classList.toggle('is-gold', next === scenes.length);
        clearTimeout(hintTimer);
        hint.classList.remove('is-visible');
        drag = null;
        let timeout;
        try {
            const loaded = Promise.race([
                images[next].decode(),
                new Promise((_, reject) => {
                    timeout = setTimeout(() => reject(new Error('Scene timed out')), 12000);
                })
            ]);
            await Promise.all([cover(next), loaded]);
            hideTitle();
            resetMotion(view);
            stage = next;
            dialog.classList.toggle('is-landed', stage === scenes.length);
            if (stage === scenes.length) {
                stopTilt();
                world.replaceChildren(images[stage]);
                world.removeAttribute('style');
                // The picker has already applied the biome. Only discovery grants access.
                if (exploringUnknown) enterShelter();
                instructions.textContent = shelterInstructions;
                title(shelterName, 'a home for names the world forgot');
            } else {
                prepareScene();
                if (stage === 0) title('Unknown', 'no one has rolled this far before');
            }
            await animate(veil, { opacity: [1, 0] }, still ? 160 : 760, 'ease-out');
            veil.hidden = true;
            resetMotion(veil);
            dialog.classList.remove('is-moving');
        } catch (error) {
            console.warn('Could not open the passage.', error);
            close();
            showAppNotification('The passage faded. Try again when the connection returns.');
        } finally {
            clearTimeout(timeout);
            busy = false;
        }
    }

    function open({ shelterOnly = false } = {}) {
        if (simulationActive || isAuraCutscenePlaybackActive() || rememberClaimInProgress || dialog.open || busy) return;
        playbackRate = shelterOnly ? 1.5 : 1;
        if (shelterOnly) {
            dialog.setAttribute('aria-label', shelterName);
            instructions.textContent = shelterInstructions;
        } else {
            const box = portal.firstElementChild.getBoundingClientRect();
            dialog.style.setProperty('--origin', (box.left + box.width / 2) + 'px ' + (box.top + box.height / 2) + 'px');
        }
        still = MINIMAL_SIMULATOR || appState.reduceMotion || appState.qualityPreferences.disableUiAnimations
            || matchMedia('(prefers-reduced-motion: reduce)').matches;
        dialog.classList.toggle('is-still', still);
        const start = shelterOnly ? scenes.length : 0;
        images = [...scenes, biomeAssets.shelter].map((asset, index) => {
            if (index < start) return null;
            const image = new Image();
            image.alt = '';
            image.draggable = false;
            image.src = asset.src || asset.image;
            return image;
        });
        hint.hidden = shelterOnly;
        tilt.hidden = shelterOnly || !navigator.maxTouchPoints || !window.DeviceOrientationEvent || !window.isSecureContext;
        view.classList.remove('is-dragging');
        dialog.showModal();
        arrival.before(...atmosphere);
        if (!shelterOnly) {
            window.addEventListener('resize', resize);
            setExploringUnknown(true);
        }
        travel(start);
    }

    function close() {
        hideTitle();
        clearTimeout(hintTimer);
        stopTilt();
        window.removeEventListener('resize', resize);
        cancelAnimationFrame(frame);
        frame = 0;
        stage = -1;
        dialog.classList.remove('is-moving', 'is-landed', 'is-gold', 'is-rising');
        dialog.setAttribute('aria-label', 'Unknown');
        instructions.textContent = explorationInstructions;
        world.replaceChildren();
        echoes = [];
        images = [];
        dialog.close();
        atmosphereAnchor.before(...atmosphere);
        for (const element of [dialog, view, veil]) resetMotion(element);
        if (exploringUnknown) setExploringUnknown(false);
    }

    async function finish() {
        if (busy || !dialog.open) return;
        busy = true;
        await animate(dialog, { opacity: [1, 0] }, still ? 140 : 620);
        close();
        busy = false;
    }

    portal.addEventListener('click', () => open());
    primaryBiome.addEventListener('change', () => {
        if (primaryBiome.value !== 'shelter') return;
        // Let biome constraints settle and return focus to the picker before opening the dialog.
        queueMicrotask(() => {
            if (shelterUnlocked && !primaryBiome.disabled && primaryBiome.value === 'shelter') {
                open({ shelterOnly: true });
            }
        });
    });
    dialog.addEventListener('cancel', event => { event.preventDefault(); finish(); });
    back.addEventListener('click', finish);
    dialog.addEventListener('click', () => { if (stage === scenes.length) finish(); });
    jump.addEventListener('click', () => {
        if (scenes[stage]) travel(stage + 1);
    });
    jump.addEventListener('focus', () => {
        if (scenes[stage] && jump.matches(':focus-visible')) moveCamera(...scenes[stage].target);
    });
    view.addEventListener('keydown', event => {
        if (busy || !scenes[stage] || event.altKey || event.ctrlKey || event.metaKey) return;
        if ((event.key === 'Enter' || event.key === ' ') && event.target === view && jump.classList.contains('is-near')) {
            event.preventDefault();
            travel(stage + 1);
            return;
        }
        const steps = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
        const step = steps[event.key];
        if (!step) return;
        event.preventDefault();
        pointer = null;
        moveCamera(camera.toX + step[0] * width * 0.14 / imageWidth, camera.toY + step[1] * height * 0.14 / imageHeight);
    });

    view.addEventListener('pointerdown', event => {
        if (busy || !scenes[stage] || !event.isPrimary || event.button) return;
        const button = event.target.closest('button');
        const jumpTap = button === jump && event.pointerType === 'touch';
        if (button && !jumpTap) return;
        pointer = { x: event.clientX, y: event.clientY };
        if (!frame) frame = requestAnimationFrame(draw);
        view.setPointerCapture(event.pointerId);
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, u: camera.x, v: camera.y, jumpTap };
        view.classList.add('is-dragging');
    });
    view.addEventListener('pointermove', event => {
        if (busy || !scenes[stage] || !event.isPrimary) return;
        pointer = event.pointerType === 'touch' ? null : { x: event.clientX, y: event.clientY };
        if (drag && drag.id === event.pointerId) {
            const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
            if (drag.jumpTap && Math.hypot(dx, dy) < 10) return;
            drag.jumpTap = false;
            moveCamera(drag.u - dx / imageWidth, drag.v - dy / imageHeight);
        } else if (!frame) frame = requestAnimationFrame(draw);
    });
    // Touch browsers can suppress the next synthetic click after a swipe.
    view.addEventListener('pointerup', event => {
        if (drag?.jumpTap && drag.id === event.pointerId) travel(stage + 1);
    });
    view.addEventListener('lostpointercapture', () => {
        drag = null;
        view.classList.remove('is-dragging');
    });

    function lookAround(event) {
        if (event.beta == null || event.gamma == null || !scenes[stage] || busy || drag) {
            orientation = null;
            return;
        }
        const { beta, gamma } = event;
        const angle = (screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180;
        if (orientation) {
            const dx = gamma - orientation.gamma, dy = beta - orientation.beta;
            if (Math.abs(dx) < 30 && Math.abs(dy) < 30) {
                moveCamera(camera.toX + (dx * Math.cos(angle) + dy * Math.sin(angle)) / 115,
                    camera.toY + (dy * Math.cos(angle) - dx * Math.sin(angle)) / 100);
            }
        }
        orientation = { beta, gamma };
    }

    function stopTilt() {
        window.removeEventListener('deviceorientation', lookAround);
        tilt.setAttribute('aria-pressed', 'false');
        orientation = null;
    }

    tilt.addEventListener('click', async () => {
        if (tilt.getAttribute('aria-pressed') === 'true') return stopTilt();
        try {
            if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') return;
            if (!dialog.open || !scenes[stage]) return;
            window.addEventListener('deviceorientation', lookAround);
            tilt.setAttribute('aria-pressed', 'true');
        } catch {
            tilt.hidden = true;
        }
    });
})();
