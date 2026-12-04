(() => {
    'use strict';

    const launcher = document.getElementById('snowflake-launcher');
    const dialog = document.getElementById('snowflake-editor');
    const form = document.getElementById('snowflake-controls');
    const preset = document.getElementById('snowflake-preset');
    const shareDialog = document.getElementById('snowflake-share-options');
    const shareError = document.getElementById('snowflake-share-error');
    const shareStatus = document.getElementById('snowflake-share-status');
    SnowflakePatterns.populate(form);
    const controls = [...form.querySelectorAll('select, input[type="range"]')];
    const outputs = [...form.querySelectorAll('output')];
    const branchControls = ['layout', 'length', 'angle'].map(name => form.elements.namedItem(name));
    const patternControls = Object.entries({
        centerPattern: ['centerSize', 'centerRotation'],
        stemPattern: ['stemWidth', 'stemCore'],
        innerPattern: ['innerScale'],
        middlePattern: ['middleScale'],
        outerPattern: ['outerScale'],
        linkPattern: ['linkPosition', 'linkBands'],
        tipPattern: ['tipScale']
    }).map(([pattern, names]) => [pattern, names.map(name => form.elements.namedItem(name))]);
    const basicCenter = form.elements.namedItem('center');
    const basicTips = form.elements.namedItem('tips');
    const defaults = Object.fromEntries(controls.map(control => [control.name, control.type === 'range'
        ? Number(control.defaultValue)
        : ([...control.options].find(option => option.defaultSelected) ?? control.options[0]).value]));
    const presets = {
        classic: defaults,
        fern: { ...defaults, layout: 'curves', branches: 4, length: 19, angle: 62, tips: 'plain', center: 'star', thickness: 3, hue: 154 },
        crystal: { ...defaults, layout: 'crystals', branches: 1, length: 20, angle: 68, tips: 'diamond', center: 'polygon', ends: 'square', thickness: 3, hue: 220 },
        needle: { ...defaults, arms: '8', layout: 'barbs', branches: 1, length: 13, angle: 72, tips: 'plain', center: 'ring', thickness: 3, saturation: 20, finish: 'solid' },
        aurora: { ...defaults, arms: '5', layout: 'barbs', branches: 3, angle: 55, tips: 'bead', center: 'ring', thickness: 3, hue: 283, saturation: 92, lightness: 74, finish: 'iridescent' },
        lace: {
            ...defaults, branches: 1, length: 11, thickness: 1.75, hue: 204, centerPattern: 'center-petals-8', centerSize: 9,
            stemPattern: 'stem-rails-1', stemWidth: 2, middlePattern: 'section-leaf-2', middleScale: 70,
            linkPattern: 'links-scallop-2', linkPosition: 26, tipPattern: 'tip-diamond-2'
        },
        web: {
            ...defaults, arms: '8', branches: 0, thickness: 1.5, hue: 223, centerPattern: 'center-polygon-12', centerSize: 12,
            outerPattern: 'section-bead-1', outerScale: 80, linkPattern: 'links-diamond-2', linkPosition: 26, linkBands: 2,
            tipPattern: 'tip-arrow-2'
        }
    };
    const storageKey = 'solsRollingCalculator:snowflakeDesign:v1';
    const viewBox = '-50 -50 100 100';
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 96;
    let spriteDirty = true;

    function svgElement(tag, attributes) {
        const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
        for (const [attribute, value] of Object.entries(attributes)) node.setAttribute(attribute, value);
        return node;
    }

    const definitions = svgElement('svg', { class: 'snowflake-definitions', width: 0, height: 0, 'aria-hidden': 'true' });
    const defs = svgElement('defs', {});
    const ink = svgElement('linearGradient', {
        id: 'snowflake-ink', gradientUnits: 'userSpaceOnUse', x1: -36, y1: -44, x2: 36, y2: 44
    });
    const stops = [0, 0.5, 1].map(offset => svgElement('stop', { offset }));
    ink.append(...stops);
    const shape = svgElement('symbol', { id: 'snowflake-shape', viewBox });
    const outline = svgElement('path', { fill: 'none', stroke: 'url(#snowflake-ink)' });
    shape.append(outline);
    defs.append(ink, shape);
    definitions.append(defs);
    document.body.append(definitions);

    function createFlake() {
        const flake = svgElement('svg', { viewBox, 'aria-hidden': 'true', focusable: 'false' });
        flake.append(svgElement('use', { href: `#${shape.id}`, x: -50, y: -50, width: 100, height: 100 }));
        return flake;
    }

    function drawSnowflake(design) {
        outline.setAttribute('d', SnowflakePatterns.draw(design));
        outline.setAttribute('stroke-width', design.thickness);
        outline.setAttribute('stroke-linecap', design.ends);
        outline.setAttribute('stroke-linejoin', design.ends === 'round' ? 'round' : 'bevel');
    }

    function snowflakeColors({ hue, saturation, lightness, finish }) {
        const tint = (hueShift, lightnessShift) =>
            `hsl(${hue + hueShift} ${saturation}% ${Math.min(100, Math.max(0, lightness + lightnessShift))}%)`;
        const base = tint(0, 0);
        return {
            solid: [base, base, base],
            frosted: [tint(-8, 11), base, tint(9, -7)],
            iridescent: [tint(-55, 8), base, tint(62, 4)]
        }[finish];
    }

    function colorSnowflake(design) {
        const colors = snowflakeColors(design);
        stops.forEach((stop, index) => stop.setAttribute('stop-color', colors[index]));
        document.documentElement.style.setProperty('--snowflake-color', colors[1]);
    }

    function choicePreview(select, option) {
        if (select.name === 'finish') {
            const colors = snowflakeColors({ ...defaults, finish: option.value });
            const swatch = document.createElement('span');
            swatch.className = 'snowflake-choice__swatch';
            swatch.style.backgroundImage = `linear-gradient(135deg, ${colors.join(', ')})`;
            return swatch;
        }

        let pattern;
        if (select === preset) {
            const sample = presets[option.value];
            if (!sample) return createFlake();
            pattern = {
                d: SnowflakePatterns.draw(sample), viewBox, width: Math.max(sample.thickness, 2),
                color: snowflakeColors(sample)[1], ends: sample.ends
            };
        } else {
            pattern = SnowflakePatterns.preview(select.name, option.value);
        }
        if (!pattern) return null;

        const svg = svgElement('svg', { viewBox: pattern.viewBox, focusable: 'false' });
        svg.append(svgElement('path', {
            d: pattern.d, fill: 'none', stroke: pattern.color || 'currentColor', 'stroke-width': pattern.width,
            'stroke-linecap': pattern.ends || 'round', 'stroke-linejoin': pattern.ends === 'square' ? 'bevel' : 'round'
        }));
        return svg;
    }

    const dropdowns = SnowflakeDropdowns.bind([preset, ...controls.filter(control => control.tagName === 'SELECT')], choicePreview);

    function drawPreviewBackground(context) {
        const background = context.createRadialGradient(0, 0, 0, 0, 0, 57);
        background.addColorStop(0, '#214460');
        background.addColorStop(1, '#091722');
        context.fillStyle = background;
        context.fillRect(-50, -50, 100, 100);

        context.beginPath();
        for (let line = -40; line <= 40; line += 10) {
            context.moveTo(line, -50);
            context.lineTo(line, 50);
            context.moveTo(-50, line);
            context.lineTo(50, line);
        }
        context.lineWidth = 0.25;
        context.strokeStyle = '#87cee520';
        context.stroke();
        context.beginPath();
        context.arc(0, 0, 40.5, 0, 2 * Math.PI);
        context.strokeStyle = '#9ddfff40';
        context.stroke();
    }

    function paintSnowflake(context, shadowBlur) {
        const coordinates = ['x1', 'y1', 'x2', 'y2'].map(name => Number(ink.getAttribute(name)));
        const gradient = context.createLinearGradient(...coordinates);
        for (const stop of stops) gradient.addColorStop(Number(stop.getAttribute('offset')), stop.getAttribute('stop-color'));
        context.strokeStyle = gradient;
        context.lineWidth = Number(outline.getAttribute('stroke-width'));
        context.lineCap = outline.getAttribute('stroke-linecap');
        context.lineJoin = outline.getAttribute('stroke-linejoin');
        context.shadowBlur = shadowBlur;
        context.shadowColor = stops[1].getAttribute('stop-color');
        context.stroke(new Path2D(outline.getAttribute('d')));
    }

    function getSprite() {
        if (!spriteDirty) return sprite;
        const context = sprite.getContext('2d');
        if (!context) return null;
        const size = sprite.width;
        context.resetTransform();
        context.clearRect(0, 0, size, size);
        context.setTransform(size / 100, 0, 0, size / 100, size / 2, size / 2);
        paintSnowflake(context, 4);
        spriteDirty = false;
        return sprite;
    }

    function downloadPreview(event) {
        const withBackground = event.currentTarget.dataset.snowflakeBackground === 'preview';
        const canvas = document.createElement('canvas');
        const size = 768;
        canvas.width = canvas.height = size;
        const context = canvas.getContext('2d');
        if (!context) {
            event.preventDefault();
            shareError.textContent = 'Could not create the PNG. Try sharing again.';
            return;
        }
        context.setTransform(size / 100, 0, 0, size / 100, size / 2, size / 2);
        if (withBackground) drawPreviewBackground(context);

        context.scale(0.77, 0.77);
        paintSnowflake(context, 18);

        const link = document.createElement('a');
        link.download = withBackground ? 'winter-snowflake.png' : 'winter-snowflake-transparent.png';
        link.href = canvas.toDataURL('image/png');
        shareDialog.append(link);
        link.click();
        link.remove();
        shareStatus.textContent = `Attach ${link.download} in Discord to share it.`;
        shareDialog.close();
    }

    let design;
    function refreshDesign() {
        shareStatus.textContent = '';
        design = Object.fromEntries(controls.map(control => [control.name,
            control.type === 'range' ? control.valueAsNumber : control.value]));
        drawSnowflake(design);
        colorSnowflake(design);
        spriteDirty = true;
        for (const control of branchControls) control.disabled = design.branches === 0;
        for (const [pattern, related] of patternControls) {
            for (const control of related) control.disabled = !design[pattern];
        }
        basicCenter.disabled = Boolean(design.centerPattern);
        basicTips.disabled = Boolean(design.tipPattern);
        for (const output of outputs) {
            const control = document.getElementById(output.htmlFor[0]);
            const unit = control.dataset.unit ?? (control.name === 'angle' || control.name === 'hue' ? '°'
                : control.name === 'saturation' || control.name === 'lightness' ? '%' : '');
            output.value = `${control.value}${unit}`;
            syncRangeSliderVisual(control);
        }
        preset.value = Object.keys(presets).find(name => controls.every(control =>
            design[control.name] === presets[name][control.name])) ?? '';
        dropdowns.refresh();
    }

    function applyDesign(values) {
        for (const control of controls) {
            const value = values?.[control.name];
            if (control.type === 'range') {
                control.valueAsNumber = Number.isFinite(value) ? value : defaults[control.name];
            } else {
                control.value = [...control.options].some(option => option.value === value) ? value : defaults[control.name];
            }
        }
        refreshDesign();
    }

    function saveDesign() {
        try {
            localStorage.setItem(storageKey, JSON.stringify(design));
        } catch {
            // The shared SVG still updates when storage is unavailable.
        }
    }

    let savedDesign;
    try {
        savedDesign = JSON.parse(localStorage.getItem(storageKey));
    } catch {
        // Use the default design if saved data cannot be read.
    }
    applyDesign(savedDesign);
    launcher.prepend(createFlake());
    dialog.querySelector('.snowflake-editor__stage').append(createFlake());

    form.addEventListener('input', refreshDesign);
    form.addEventListener('change', saveDesign);
    preset.addEventListener('change', () => {
        applyDesign(presets[preset.value]);
        saveDesign();
    });
    document.getElementById('snowflake-reset').addEventListener('click', () => {
        applyDesign(defaults);
        saveDesign();
    });
    document.getElementById('snowflake-share').addEventListener('click', () => {
        shareError.textContent = '';
        shareDialog.showModal();
    });
    for (const choice of shareDialog.querySelectorAll('[data-snowflake-background]')) {
        choice.href = shareDialog.dataset.discordChannel;
        choice.addEventListener('click', downloadPreview);
    }
    function updateVisibleViewport() {
        const viewport = window.visualViewport;
        if (!dialog.open || !viewport) return;
        const root = document.documentElement;
        if (viewport.scale !== 1) {
            root.style.removeProperty('--snowflake-visible-height');
            root.style.removeProperty('--snowflake-visible-top');
            root.style.removeProperty('--snowflake-visible-bottom');
            return;
        }
        const top = Math.max(0, viewport.offsetTop);
        const bottom = Math.max(0, root.clientHeight - viewport.height - top);
        root.style.setProperty('--snowflake-visible-height', `${viewport.height}px`);
        root.style.setProperty('--snowflake-visible-top', `${top}px`);
        root.style.setProperty('--snowflake-visible-bottom', `${bottom}px`);
    }
    window.visualViewport?.addEventListener('resize', updateVisibleViewport);
    window.visualViewport?.addEventListener('scroll', updateVisibleViewport);
    launcher.addEventListener('click', () => {
        dialog.showModal();
        updateVisibleViewport();
    });
    dialog.querySelectorAll('[data-snowflake-close]').forEach(button => {
        button.addEventListener('click', () => dialog.close());
    });

    function setActive(active) {
        launcher.hidden = !active;
        if (active) return;
        dropdowns.close();
        if (shareDialog.open) shareDialog.close();
        if (dialog.open) dialog.close();
    }

    globalThis.WinterSnowflake = Object.freeze({ getSprite, setActive });
})();
