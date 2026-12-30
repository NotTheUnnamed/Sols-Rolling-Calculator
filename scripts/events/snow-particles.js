(() => {
    'use strict';

    const fullTurn = 2 * Math.PI;
    const radians = Math.PI / 180;
    const maxCanvasPixels = 1250000;
    const maxTrailFlakes = 100;
    const snowflakesPerTrailFlake = 50;
    const collectSound = new Audio('files/sounds/other/snowCollect.mp3');
    collectSound.dataset.volume = '0.3';
    let trailLength = 0;
    const random = randomDecimalBetween;
    const field = createLayer('snow-field__canvas');
    const foreground = createLayer('snow-interaction-canvas');
    let fieldFlakes = [];
    let animateField = true;
    const interactionFlakes = [];
    let frame = 0;

    function createLayer(className) {
        const canvas = document.createElement('canvas');
        canvas.className = className;
        canvas.setAttribute('aria-hidden', 'true');
        return { canvas, context: canvas.getContext('2d'), width: 0, height: 0, ratio: 0, lastDraw: -Infinity };
    }

    function resizeLayer(layer) {
        const width = Math.max(1, document.documentElement.clientWidth);
        const height = Math.max(1, window.innerHeight);
        const ratio = Math.min(window.devicePixelRatio || 1, 1.25, Math.sqrt(maxCanvasPixels / (width * height)));
        if (width === layer.width && height === layer.height && ratio === layer.ratio) return false;
        layer.width = width;
        layer.height = height;
        layer.ratio = ratio;
        layer.lastDraw = -Infinity;
        layer.canvas.width = Math.max(1, Math.floor(width * ratio));
        layer.canvas.height = Math.max(1, Math.floor(height * ratio));
        return true;
    }

    function clearLayer({ canvas, context }) {
        context.resetTransform();
        context.clearRect(0, 0, canvas.width, canvas.height);
    }

    function paintFlake({ context, ratio }, sprite, x, y, size, angle, opacity) {
        const cos = Math.cos(angle) * ratio;
        const sin = Math.sin(angle) * ratio;
        context.setTransform(cos, sin, -sin, cos, x * ratio, y * ratio);
        context.globalAlpha = opacity;
        context.drawImage(sprite, -size / 2, -size / 2, size, size);
    }

    function setField(container, animate = true) {
        if (!container) {
            field.canvas.remove();
            fieldFlakes = [];
            return;
        }
        if (!field.context) return;

        if (resizeLayer(field) || !fieldFlakes.length) {
            const count = Math.min(36, Math.max(12, Math.floor(field.width * field.height / 90000)));
            fieldFlakes = Array.from({ length: count }, () => ({
                x: random(0, field.width), size: random(9, 20), opacity: random(0.5, 0.9),
                duration: random(9500, 17000), offset: random(0, 1), drift: random(-32, 32),
                sway: random(6, 18), swayRate: fullTurn / random(4500, 8500), angle: random(0, fullTurn)
            }));
        }
        if (field.canvas.parentElement !== container) container.replaceChildren(field.canvas);
        animateField = animate;
        if (animate) {
            if (globalThis.WinterSnowflakes) preloadSoundEffect(collectSound);
            requestDraw();
        } else {
            refreshStillField();
        }
    }

    function drawField(now, sprite) {
        clearLayer(field);
        for (const flake of fieldFlakes) {
            const elapsed = now / flake.duration + flake.offset;
            const cycle = Math.floor(elapsed);
            const progress = elapsed - cycle;
            flake.visible = false;
            if (flake.collectedCycle === cycle) continue;
            const x = flake.x + flake.drift * progress + flake.sway * Math.sin(now * flake.swayRate + flake.angle);
            const y = (field.height + 2 * flake.size) * progress - flake.size;
            const opacity = flake.opacity * Math.min(1, progress * 9, (1 - progress) * 6);
            flake.visible = opacity > 0.1;
            flake.screenX = x;
            flake.screenY = y;
            flake.cycle = cycle;
            paintFlake(field, sprite, x, y, flake.size, flake.angle + fullTurn * progress, opacity);
        }
        field.lastDraw = now;
    }

    function collectAt(x, y) {
        if (!field.canvas.isConnected || !animateField || !globalThis.WinterSnowflakes?.canCollect) return false;
        let nearest;
        let best = Infinity;
        for (const flake of fieldFlakes) {
            if (!flake.visible) continue;
            const distance = Math.hypot(x - flake.screenX, y - flake.screenY);
            if (distance <= Math.max(12, flake.size / 2 + 5) && distance < best) {
                nearest = flake;
                best = distance;
            }
        }
        if (!nearest) return false;
        // Hide this flake immediately, even while the cross-tab balance lock is pending.
        nearest.visible = false;
        nearest.collectedCycle = nearest.cycle;
        WinterSnowflakes.collect();
        playSoundEffect(collectSound, 'effects');
        const popup = document.createElement('span');
        popup.className = 'snow-pickup';
        popup.setAttribute('aria-hidden', 'true');
        popup.textContent = `+${WinterSnowflakes.pickupValue}`;
        popup.style.left = `${nearest.screenX}px`;
        popup.style.top = `${nearest.screenY}px`;
        document.body.append(popup);
        popup.addEventListener('animationend', () => popup.remove(), { once: true });
        return true;
    }

    function refreshStillField() {
        if (animateField || !field.canvas.isConnected) return;
        const sprite = WinterSnowflake.getSprite();
        if (sprite) drawField(0, sprite);
    }

    function clearEffects() {
        interactionFlakes.length = 0;
        if (!foreground.canvas.isConnected) return;
        clearLayer(foreground);
        foreground.canvas.remove();
    }

    function prepareEffects(surface) {
        if (!foreground.context) return false;
        if (foreground.canvas.parentElement !== surface) {
            clearEffects();
            resizeLayer(foreground);
            foreground.lastDraw = -Infinity;
            surface.append(foreground.canvas);
        }
        return true;
    }

    function trimEffects(burst, remaining) {
        for (let i = interactionFlakes.length - 1; i >= 0; i--) {
            if (Boolean(interactionFlakes[i].drag) !== burst) continue;
            if (remaining > 0) remaining--;
            else interactionFlakes.splice(i, 1);
        }
    }

    function setTrailLength(balance) {
        trailLength = Math.min(maxTrailFlakes, Math.floor(balance / snowflakesPerTrailFlake));
        trimEffects(false, trailLength);
        if (!interactionFlakes.length) clearEffects();
    }

    function burst(surface, x, y) {
        if (!prepareEffects(surface)) return;
        const start = performance.now();
        const direction = random(0, fullTurn);
        for (let index = 0; index < 8; index++) {
            const angle = direction + (index + random(-0.3, 0.3)) * fullTurn / 8;
            const speed = random(105, 185);
            const phase = random(0, fullTurn);
            interactionFlakes.push({
                x, y, start, duration: random(1.27, 1.75), size: random(10, 18), angle: random(0, fullTurn),
                spin: random(-115, 115) * radians, opacity: random(0.76, 0.98), drag: random(4.7, 6.2),
                launchX: Math.cos(angle) * speed, launchY: Math.sin(angle) * speed, fallSpeed: random(40, 65),
                breeze: random(-12, 12), sway: random(2, 7), swaySpeed: random(3.5, 6), phase, initialSway: Math.sin(phase)
            });
        }
        trimEffects(true, 64);
        requestDraw();
    }

    function trail(surface, x, y, stepX, stepY, count) {
        if (!trailLength || !prepareEffects(surface)) return;
        const start = performance.now();
        const first = Math.max(0, count - trailLength);
        for (let index = first; index < count; index++) {
            interactionFlakes.push({
                x: x + stepX * index, y: y + stepY * index, start, duration: random(1.7, 2.1),
                size: random(9, 16), angle: random(0, fullTurn), spin: random(-48, 48) * radians,
                drift: random(-14, 14), fallDistance: random(22, 43)
            });
        }
        trimEffects(false, trailLength);
        requestDraw();
    }

    function drawEffects(now, sprite) {
        clearLayer(foreground);
        let alive = 0;
        for (const flake of interactionFlakes) {
            const time = Math.max(0, now - flake.start) / 1000;
            const progress = time / flake.duration;
            if (progress >= 1) continue;
            interactionFlakes[alive++] = flake;

            if (flake.drag) {
                const launchTime = -Math.expm1(-flake.drag * time) / flake.drag;
                const fallTime = time - launchTime;
                const flutter = flake.sway * (Math.sin(flake.phase + flake.swaySpeed * time) - flake.initialSway) * (1 - Math.exp(-4 * time));
                const x = flake.x + flake.launchX * launchTime + flake.breeze * fallTime + flutter;
                const y = flake.y + flake.launchY * launchTime + flake.fallSpeed * fallTime;
                const turn = flake.angle + flake.spin * (launchTime + 0.4 * fallTime);
                const fade = Math.max(0, (progress - 0.48) / 0.52);
                const opacity = flake.opacity * Math.min(1, time / 0.06) * (1 - fade * fade * (3 - 2 * fade));
                paintFlake(foreground, sprite, x, y, flake.size, turn, opacity);
            } else {
                const x = flake.x + flake.drift * progress;
                const y = flake.y + flake.fallDistance * progress * (0.72 + 0.28 * progress);
                const opacity = 0.9 * Math.min(1 - progress * 0.4, (1 - progress) / 0.64);
                paintFlake(foreground, sprite, x, y, flake.size, flake.angle + flake.spin * progress, opacity);
            }
        }
        interactionFlakes.length = alive;
        if (!alive) foreground.canvas.remove();
        foreground.lastDraw = now;
    }

    function requestDraw() {
        if (!frame && !document.hidden && ((animateField && field.canvas.isConnected) || interactionFlakes.length)) {
            frame = requestAnimationFrame(draw);
        }
    }

    function draw(now) {
        frame = 0;
        const drawAmbient = animateField && field.canvas.isConnected && now - field.lastDraw >= 32.5;
        const drawForeground = interactionFlakes.length && now - foreground.lastDraw >= 15.8;
        if (drawAmbient || drawForeground) {
            const sprite = WinterSnowflake.getSprite();
            if (!sprite) return;
            if (drawAmbient) drawField(now, sprite);
            if (drawForeground) drawEffects(now, sprite);
        }
        requestDraw();
    }

    window.addEventListener('resize', () => {
        if (foreground.canvas.isConnected) resizeLayer(foreground);
    }, { passive: true });
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            cancelAnimationFrame(frame);
            frame = 0;
            clearEffects();
        } else {
            requestDraw();
        }
    });

    globalThis.SnowParticles = Object.freeze({ setField, refreshStillField, collectAt, setTrailLength, burst, trail, clearEffects });
})();
