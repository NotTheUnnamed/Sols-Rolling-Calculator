(() => {
    'use strict';

    const fullTurn = 2 * Math.PI;
    const radians = Math.PI / 180;
    const groups = { center: [], stem: [], section: [], links: [], tip: [] };
    const recipes = new Map();
    const integers = (first, last) => Array.from({ length: last - first + 1 }, (_, index) => first + index);
    const widths = [['Narrow', 0.72], ['Balanced', 1], ['Wide', 1.24]];
    const strengths = [['Fine', 0.62], ['Light', 0.76], ['Medium', 0.9], ['Full', 1], ['Bold', 1.16], ['Deep', 1.32]];

    function addGroup(category, title, shape, variants) {
        const entries = variants.map((variant, index) => {
            const id = `${category}-${shape}-${index + 1}`;
            recipes.set(id, { ...variant, shape });
            return { id, label: variant.label };
        });
        groups[category].push({ title, entries });
    }

    addGroup('center', 'Rings', 'rings', [
        { label: 'Single ring', count: 1, spacing: 0 },
        ...integers(2, 4).flatMap(count => widths.map(([name, scale]) => ({
            label: `${count} rings · ${name.toLowerCase()} spacing`, count, spacing: 0.2 * scale
        })))
    ]);
    addGroup('center', 'Polygons', 'polygon', integers(3, 12).flatMap(sides => [
        { label: `${sides}-sided polygon`, sides, nested: false },
        { label: `${sides}-sided nested polygon`, sides, nested: true }
    ]));
    addGroup('center', 'Stars', 'star', integers(4, 12).flatMap(sides => [
        { label: `${sides}-point star · shallow`, sides, depth: 0.78 },
        { label: `${sides}-point star · balanced`, sides, depth: 0.58 },
        { label: `${sides}-point star · deep`, sides, depth: 0.37 }
    ]));
    addGroup('center', 'Petals', 'petals', integers(3, 10).flatMap(sides => [
        { label: `${sides} petals · open`, sides, depth: 0.38 },
        { label: `${sides} petals · rounded`, sides, depth: 0.66 }
    ]));
    addGroup('center', 'Gears', 'gear', integers(4, 12).flatMap(sides => [
        { label: `${sides}-tooth gear · shallow`, sides, depth: 0.78 },
        { label: `${sides}-tooth gear · deep`, sides, depth: 0.54 }
    ]));

    for (const [shape, name] of [['rails', 'Rails'], ['zigzag', 'Zigzag'], ['waves', 'Waves'], ['steps', 'Steps'], ['beads', 'Beaded spine']]) {
        addGroup('stem', name, shape, [2, 3].flatMap(count => widths.map(([width, scale]) => ({
            label: `${name} · ${width.toLowerCase()}, ${count} sections`, count, scale
        }))));
    }

    for (const [shape, name] of [
        ['leaf', 'Leaves'], ['diamond', 'Diamonds'], ['blade', 'Blades'], ['ribbon', 'Ribbons'],
        ['crossbar', 'Crossbars'], ['hook', 'Hooks'], ['bead', 'Beads'], ['feather', 'Feathers']
    ]) {
        addGroup('section', name, shape, [1, 2].flatMap(count => widths.map(([width, scale]) => ({
            label: `${name} · ${width.toLowerCase()}, ${count === 1 ? 'single' : 'paired'}`, count, scale
        }))));
    }

    addGroup('links', 'Chords', 'chord', integers(1, 3).flatMap(skip => [
        { label: `Single chord · span ${skip}`, skip, count: 1 },
        { label: `Double chord · span ${skip}`, skip, count: 2 }
    ]));
    for (const [shape, name] of [
        ['arch', 'Outward arches'], ['scallop', 'Inward arches'], ['chevron', 'Chevrons'], ['notch', 'Notches'],
        ['step', 'Steps'], ['diamond', 'Diamond links'], ['cross', 'Crossed links'], ['weave', 'Woven links']
    ]) {
        addGroup('links', name, shape, strengths.map(([strength, scale]) => ({
            label: `${name} · ${strength.toLowerCase()}`, scale
        })));
    }

    for (const [shape, name] of [['fork', 'Forks'], ['diamond', 'Crystals'], ['loop', 'Loops'], ['crown', 'Crowns'], ['arrow', 'Arrows'], ['bud', 'Buds']]) {
        addGroup('tip', name, shape, strengths.map(([strength, scale]) => ({
            label: `${name} · ${strength.toLowerCase()}`, scale
        })));
    }

    function populate(form) {
        for (const select of form.querySelectorAll('[data-snowflake-pattern]')) {
            const patternGroups = groups[select.dataset.snowflakePattern];
            const options = patternGroups.map(({ title, entries }) => {
                const group = document.createElement('optgroup');
                group.label = title;
                group.append(...entries.map(({ id, label }) => new Option(label, id)));
                return group;
            });
            select.append(...options);
        }
    }

    function formatPoint(x, y) {
        return `${x.toFixed(2)} ${y.toFixed(2)}`;
    }

    function polar(angle, radius) {
        return formatPoint(Math.sin(angle) * radius, -Math.cos(angle) * radius);
    }

    function polygon(sides, rotation, radii) {
        const vertices = Array.from({ length: sides * radii.length }, (_, index) =>
            polar(rotation + index * fullTurn / (sides * radii.length), radii[index % radii.length]));
        return `M${vertices.join('L')}Z`;
    }

    function circle(point, x, y, radius) {
        const left = point(x - radius, y);
        const right = point(x + radius, y);
        const arc = `A${radius.toFixed(2)} ${radius.toFixed(2)} 0 1 0 `;
        return `M${left}${arc}${right}${arc}${left}Z`;
    }

    function drawCenter(path, recipe, radius, rotation) {
        switch (recipe.shape) {
            case 'rings':
                for (let index = 0; index < recipe.count; index++) {
                    path.push(circle(formatPoint, 0, 0, radius * (1 - index * recipe.spacing)));
                }
                break;
            case 'polygon':
                path.push(polygon(recipe.sides, rotation, [radius]));
                if (recipe.nested) path.push(polygon(recipe.sides, rotation + Math.PI / recipe.sides, [radius * 0.58]));
                break;
            case 'star':
                path.push(polygon(recipe.sides, rotation, [radius, radius * recipe.depth]));
                break;
            case 'petals': {
                const step = fullTurn / recipe.sides;
                let petals = `M${polar(rotation, radius)}`;
                for (let index = 0; index < recipe.sides; index++) {
                    const angle = rotation + index * step;
                    petals += `Q${polar(angle + step * 0.14, radius * (1.2 - recipe.depth * 0.2))} ${polar(angle + step / 2, radius * recipe.depth)}`;
                    petals += `Q${polar(angle + step * 0.86, radius * (1.2 - recipe.depth * 0.2))} ${polar(angle + step, radius)}`;
                }
                path.push(`${petals}Z`);
                break;
            }
            case 'gear':
                path.push(polygon(recipe.sides, rotation, [radius, radius, radius * recipe.depth, radius * recipe.depth]));
                break;
        }
    }

    function drawStem(path, point, start, end, recipe, width, spine) {
        if (!recipe || spine === 'solid') path.push(`M${point(0, start)}L${point(0, end)}`);
        if (!recipe) return;
        const amplitude = width * recipe.scale;
        const length = (end - start) / recipe.count;
        if (recipe.shape === 'rails') {
            for (const side of [-1, 1]) {
                const edge = side * amplitude;
                path.push(`M${point(0, start)}L${point(edge, start + 3)}L${point(edge, end - 3)}L${point(0, end)}`);
            }
            for (let index = 1; index < recipe.count; index++) {
                const radius = start + index * length;
                path.push(`M${point(-amplitude, radius)}L${point(amplitude, radius)}`);
            }
            return;
        }

        let stem = `M${point(0, start)}`;
        for (let index = 0; index < recipe.count; index++) {
            const radius = start + index * length;
            const side = index % 2 ? -amplitude : amplitude;
            const next = point(0, radius + length);
            switch (recipe.shape) {
                case 'zigzag': stem += `L${point(side, radius + length / 2)}L${next}`; break;
                case 'waves': stem += `Q${point(side * 1.8, radius + length / 2)} ${next}`; break;
                case 'steps': stem += `L${point(side, radius + length * 0.22)}L${point(side, radius + length * 0.72)}L${next}`; break;
                case 'beads': {
                    const bead = Math.min(amplitude * 0.8, length * 0.24);
                    const middle = radius + length / 2;
                    stem += `L${point(0, middle - bead)}M${point(0, middle + bead)}L${next}`;
                    path.push(circle(point, 0, middle, bead));
                    break;
                }
            }
        }
        path.push(stem);
    }

    function drawBranches(path, point, design) {
        const angle = design.angle * radians;
        for (let row = 0; row < design.branches; row++) {
            const radius = 16 + 20 * (row + 1) / (design.branches + 1);
            const length = design.length * (1 - 0.1 * row);
            const rise = Math.cos(angle) * length;
            for (const side of [-1, 1]) {
                const width = side * Math.sin(angle) * length;
                const end = point(width, radius + rise);
                const start = `M${point(0, radius)}`;
                switch (design.layout) {
                    case 'curves': path.push(`${start}Q${point(width * 0.85, radius - 1)} ${end}`); break;
                    case 'barbs': path.push(`${start}L${point(width * 0.65, radius + rise * 0.3)}L${end}`); break;
                    case 'crystals':
                        path.push(`${start}L${point(width * 0.44, radius + rise * 0.86)}L${end}L${point(width * 0.62, radius + rise * 0.12)}Z`);
                        break;
                    default: path.push(`${start}L${end}`);
                }
            }
        }
    }

    function drawSection(path, point, recipe, radius, scale) {
        for (let index = 0; index < recipe.count; index++) {
            const anchor = radius + (index - (recipe.count - 1) / 2) * 5;
            const length = 5.6 * scale * (recipe.count === 2 ? 0.82 : 1);
            for (const side of [-1, 1]) {
                const width = side * 6.5 * recipe.scale * scale;
                const at = (x, y) => point(width * x, anchor + length * y);
                const start = `M${at(0, 0)}`;
                switch (recipe.shape) {
                    case 'leaf': path.push(`${start}Q${at(0.35, 0.9)} ${at(1, 0.8)}Q${at(0.72, -0.22)} ${at(0, 0)}Z`); break;
                    case 'diamond': path.push(`${start}L${at(0.47, 0.75)}L${at(1, 0.54)}L${at(0.57, -0.3)}Z`); break;
                    case 'blade': path.push(`${start}L${at(1, 1)}L${at(0.94, 0.18)}L${at(0.3, -0.28)}Z`); break;
                    case 'ribbon':
                        path.push(`${start}C${at(0.23, 0.94)} ${at(0.62, -0.67)} ${at(1, 0.21)}Q${at(0.53, 0.69)} ${at(0, 0.45)}Z`);
                        break;
                    case 'crossbar': path.push(`${start}L${at(1, 0)}M${at(1, -0.28)}L${at(1, 0.46)}`); break;
                    case 'hook': path.push(`${start}Q${at(0.72, -0.52)} ${at(0.93, 0.22)}Q${at(1.13, 0.74)} ${at(0.72, 0.9)}`); break;
                    case 'bead':
                        path.push(`${start}L${at(0.76, 0.34)}`, circle(point, width * 0.94, anchor + length * 0.45, length * 0.24));
                        break;
                    case 'feather':
                        path.push(`${start}Q${at(0.61, 0.15)} ${at(1, 0.9)}M${at(0.44, 0.27)}L${at(0.59, 0.97)}M${at(0.65, 0.46)}L${at(0.93, 0.28)}`);
                        break;
                }
            }
        }
    }

    function drawLegacyTip(path, point, type) {
        switch (type) {
            case 'forked': path.push(`M${point(-5, 43)}L${point(0, 37)}L${point(5, 43)}`); break;
            case 'diamond': path.push(`M${point(0, 35)}L${point(-4.5, 40)}L${point(0, 45)}L${point(4.5, 40)}Z`); break;
            case 'bead': path.push(`M${point(0, 38)}A3.5 3.5 0 1 0 ${point(0, 45)}A3.5 3.5 0 1 0 ${point(0, 38)}Z`); break;
        }
    }

    function drawTip(path, point, recipe, scale) {
        const length = Math.min(10.4, 7.4 * scale * recipe.scale);
        const width = 4.4 * scale * recipe.scale;
        const at = (x, y) => point(x * width, 36 + y * length);
        const start = `M${at(0, 0)}`;
        switch (recipe.shape) {
            case 'fork': path.push(`${start}L${at(0, 1)}M${at(-1, 0.9)}L${at(0, 0.23)}L${at(1, 0.9)}`); break;
            case 'diamond': path.push(`${start}L${at(-0.88, 0.47)}L${at(0, 1)}L${at(0.88, 0.47)}Z`); break;
            case 'loop': path.push(`${start}Q${at(-1.7, 0.62)} ${at(0, 1)}Q${at(1.7, 0.62)} ${at(0, 0)}Z`); break;
            case 'crown': path.push(`${start}L${at(-1, 0.95)}L${at(-0.27, 0.63)}L${at(0, 1)}L${at(0.27, 0.63)}L${at(1, 0.95)}Z`); break;
            case 'arrow': path.push(`${start}L${at(0, 1)}M${at(-1, 0.29)}L${at(0, 1)}L${at(1, 0.29)}`); break;
            case 'bud': {
                const bead = width * 0.48;
                const center = 36 + length - bead;
                path.push(`${start}L${point(0, center - bead)}`, circle(point, 0, center, bead));
                break;
            }
        }
    }

    function drawLinks(path, recipe, count, position, bands) {
        const step = fullTurn / count;
        for (let band = 0; band < bands; band++) {
            const radius = position + (band - (bands - 1) / 2) * 5;
            const width = Math.min(46 - radius, 5.5 * (recipe.scale ?? 1));
            for (let arm = 0; arm < count; arm++) {
                const point = (fraction, amount = 0) => polar((arm + fraction) * step, radius + width * amount);
                const start = point(0);
                const end = point(1);
                switch (recipe.shape) {
                    case 'chord': {
                        const skip = Math.min(recipe.skip, Math.floor(count / 2));
                        if (skip * 2 === count && arm >= skip) break;
                        path.push(`M${start}L${point(skip)}`);
                        if (recipe.count === 2) path.push(`M${point(0, -0.62)}L${point(skip, -0.62)}`);
                        break;
                    }
                    case 'arch': path.push(`M${start}Q${point(0.5, 1.35)} ${end}`); break;
                    case 'scallop': path.push(`M${start}Q${point(0.5, -1)} ${end}`); break;
                    case 'chevron': path.push(`M${start}L${point(0.5, 1)}L${end}`); break;
                    case 'notch': path.push(`M${start}L${point(0.5, -1)}L${end}`); break;
                    case 'step': path.push(`M${start}L${point(0.2, 0.65)}L${point(0.8, 0.65)}L${end}`); break;
                    case 'diamond': path.push(`M${start}L${point(0.5, 1)}L${end}L${point(0.5, -0.9)}Z`); break;
                    case 'cross': path.push(`M${point(0, -0.65)}L${point(1, 0.65)}M${point(0, 0.65)}L${point(1, -0.65)}`); break;
                    case 'weave': path.push(`M${start}C${point(0.32, 1.35)} ${point(0.68, -1.35)} ${end}`); break;
                }
            }
        }
    }

    function drawBasicCenter(path, shape, armCount) {
        if (shape === 'ring') path.push('M0 -9A9 9 0 1 0 0 9A9 9 0 1 0 0 -9Z');
        else if (shape === 'polygon') path.push(polygon(armCount, 0, [9]));
        else if (shape === 'star') path.push(polygon(armCount, 0, [9, 4]));
    }

    function drawSpokes(path, count, start, end) {
        for (let arm = 0; arm < count; arm++) {
            const angle = arm * fullTurn / count;
            path.push(`M${polar(angle, start)}L${polar(angle, end)}`);
        }
    }

    function preview(field, value) {
        const path = [];
        const recipe = recipes.get(value);
        const point = (x, radius) => formatPoint(x, -radius);
        const frame = (viewBox, width = 1.65) => ({ d: path.join(' '), viewBox, width });
        switch (field) {
            case 'arms':
                drawSpokes(path, Number(value), 0, 16);
                return frame('-20 -20 40 40', 2);
            case 'layout':
                path.push('M0 -6V-40');
                drawBranches(path, point, { layout: value, branches: 2, angle: 54, length: 17 });
                return frame('-20 -44 40 42', 2);
            case 'center':
            case 'centerPattern':
                if (recipe) drawCenter(path, recipe, 12, 0);
                else {
                    drawSpokes(path, 6, value === 'plain' || !value ? 0 : 8, 13);
                    drawBasicCenter(path, value, 6);
                }
                return frame('-16 -16 32 32', 1.35);
            case 'stemPattern':
            case 'stemCore':
                drawStem(path, point, 3, 35, field === 'stemCore' ? recipes.get('stem-rails-2') : recipe, 3, value);
                return frame('-17 -38 34 38');
            case 'innerPattern':
            case 'middlePattern':
            case 'outerPattern':
                path.push('M0 -11V11');
                if (recipe) drawSection(path, point, recipe, 0, 1.25);
                return frame('-16 -15 32 30', 1.35);
            case 'linkPattern':
                drawSpokes(path, 6, 16, 38);
                if (recipe) drawLinks(path, recipe, 6, 28, 1);
                return frame('-42 -42 84 84', 3);
            case 'tips':
            case 'tipPattern': {
                const end = recipe ? 36 : { diamond: 35, bead: 38 }[value] ?? 44;
                path.push(`M0 -29V-${end}`);
                if (recipe) drawTip(path, point, recipe, 1.15);
                else drawLegacyTip(path, point, value);
                return frame('-11 -49 22 24', 1.3);
            }
            case 'ends':
                return { d: 'M-8 6L0 -6L8 6', viewBox: '-13 -13 26 26', width: 3.5, ends: value };
        }
        return null;
    }

    function draw(design) {
        const path = [];
        const armCount = Number(design.arms);
        const center = recipes.get(design.centerPattern);
        const stem = recipes.get(design.stemPattern);
        const links = recipes.get(design.linkPattern);
        const tip = recipes.get(design.tipPattern);
        const sections = [
            { recipe: recipes.get(design.innerPattern), radius: 14, scale: design.innerScale / 100 },
            { recipe: recipes.get(design.middlePattern), radius: 25, scale: design.middleScale / 100 },
            { recipe: recipes.get(design.outerPattern), radius: 35, scale: design.outerScale / 100 }
        ].filter(section => section.recipe);
        const root = center
            ? design.centerSize * (center.shape === 'rings' ? 1 : 0.62)
            : design.center === 'plain' ? 0 : 9;
        const tipRadius = tip ? 36 : { plain: 44, forked: 44, diamond: 35, bead: 38 }[design.tips];

        for (let arm = 0; arm < armCount; arm++) {
            const angle = arm * fullTurn / armCount;
            const cos = Math.cos(angle);
            const sin = Math.sin(angle);
            const point = (x, radius) => formatPoint(x * cos + radius * sin, x * sin - radius * cos);
            drawStem(path, point, root, tipRadius, stem, design.stemWidth, design.stemCore);
            drawBranches(path, point, design);
            for (const section of sections) drawSection(path, point, section.recipe, section.radius, section.scale);
            if (tip) drawTip(path, point, tip, design.tipScale / 100);
            else drawLegacyTip(path, point, design.tips);
        }

        if (center) drawCenter(path, center, design.centerSize, design.centerRotation * radians);
        else drawBasicCenter(path, design.center, armCount);
        if (links) drawLinks(path, links, armCount, design.linkPosition, design.linkBands);
        return path.join(' ');
    }

    globalThis.SnowflakePatterns = Object.freeze({ populate, draw, preview });
})();
