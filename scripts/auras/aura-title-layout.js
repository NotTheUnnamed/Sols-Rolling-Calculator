(() => {
    'use strict';
    const titles = new Set();
    const containerSelector = '.aura-card .resource-link__content, .aura-detail__hero h1, [data-roll-feed-entry], .aura-mutation-link .aura-link-title, .cutscene-filter-toggle__aura, [data-share-aura-title]';
    const pending = new Set();
    const containerWidths = new WeakMap();
    const containerTitles = new WeakMap();
    // Moving a prepared card from the buffer to the grid usually keeps its width.
    let fittedCardWidths = new WeakMap();
    const visible = new WeakSet();
    const fontRequests = new Map();
    const preloadRequests = new WeakMap();
    let stylesReady = false;
    Promise.resolve(globalThis.AuraPageLayout?.titleAssetsReady).then(() => { stylesReady = true; });
    const visibility = new IntersectionObserver(entries => entries.forEach(({ target, isIntersecting }) => {
        if (isIntersecting) visible.add(target);
        else visible.delete(target);
        containerTitles.get(target)?.forEach(title => {
            title.parentElement.dataset.auraTitleVisibility = isIntersecting ? 'visible' : 'paused';
            if (isIntersecting) queue(title);
        });
    }), { rootMargin: '350px' });
    let scheduled = false;
    const resize = new ResizeObserver(entries => entries.forEach(({ target, contentRect }) => {
        if (containerWidths.get(target) === contentRect.width) return;
        containerWidths.set(target, contentRect.width);
        containerTitles.get(target)?.forEach(queue);
    }));
    function queue(title) {
        pending.add(title);
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(() => {
            scheduled = false;
            const batch = [...pending];
            pending.clear();
            fitTitles(batch);
        });
    }
    function measure(title, container, containerWidth) {
        const origin = title.getBoundingClientRect();
        const zoom = origin.width / title.offsetWidth || 1;
        let left = 0, top = 0, right = origin.width / zoom, bottom = origin.height / zoom;
        title.querySelectorAll('span').forEach(layer => {
            const rect = layer.getBoundingClientRect();
            if (!rect.width || !rect.height) return;
            left = Math.min(left, (rect.left - origin.left) / zoom);
            top = Math.min(top, (rect.top - origin.top) / zoom);
            right = Math.max(right, (rect.right - origin.left) / zoom);
            bottom = Math.max(bottom, (rect.bottom - origin.top) / zoom);
        });
        const padding = container.closest('.aura-mutations') ? 8 : 3;
        const width = right - left + padding * 2;
        const height = bottom - top + padding * 2;
        const available = containerWidth / zoom;
        const scale = Math.min(1, available / width);
        return { title, width, height, padding, left, top, scale };
    }
    function fittingContainer(title, eager) {
        if (!title.isConnected) {
            titles.delete(title);
            const formerContainer = title.closest(containerSelector);
            const formerTitles = formerContainer && containerTitles.get(formerContainer);
            formerTitles?.delete(title);
            if (formerTitles && !formerTitles.size) {
                resize.unobserve(formerContainer);
                visibility.unobserve(formerContainer);
                containerTitles.delete(formerContainer);
            }
            return null;
        }
        const container = title.closest(containerSelector);
        return container && (eager || visible.has(container) || container.closest('[data-aura-title-preload]')) ? container : null;
    }
    function fitTitles(batch, eager = false) {
        const entries = [];
        for (const title of batch) {
            const container = fittingContainer(title, eager);
            if (!container) continue;
            const containerWidth = container.getBoundingClientRect().width;
            if (!containerWidth || fittedCardWidths.get(title) === containerWidth) continue;
            if (stylesReady && container.closest('.aura-card')) fittedCardWidths.set(title, containerWidth);
            entries.push({ title, container, containerWidth });
        }
        entries.forEach(({ title }) => {
            title.style.transform = 'none';
            title.style.left = '0px';
            title.style.top = '0px';
        });
        const measurements = entries.map(({ title, container, containerWidth }) => measure(title, container, containerWidth));
        measurements.forEach(({ title, width, height, padding, left, top, scale }) => {
            const frame = title.parentElement;
            frame.style.width = `${width * scale}px`;
            frame.style.height = `${height * scale}px`;
            title.style.left = `${(padding - left) * scale}px`;
            title.style.top = `${(padding - top) * scale}px`;
            title.style.transform = `scale(${scale})`;
        });
    }
    function initialize(root = document) {
        globalThis.WikiTitles?.syncVisibility(root);
        const found = [...root.querySelectorAll?.('.wiki-title--aura') || []];
        if (root.matches?.('.wiki-title--aura')) found.unshift(root);
        found.forEach(title => {
            if (titles.has(title)) return;
            const container = title.closest(containerSelector);
            if (!container) return;
            const existingFrame = title.parentElement.matches('.aura-title-frame');
            const frame = existingFrame ? title.parentElement : document.createElement('span');
            frame.className = 'aura-title-frame';
            frame.dataset.auraTitleVisibility = visible.has(container) ? 'visible' : 'paused';
            if (!existingFrame) { title.before(frame); frame.append(title); }
            titles.add(title);
            if (!containerTitles.has(container)) { containerTitles.set(container, new Set()); resize.observe(container); visibility.observe(container); }
            containerTitles.get(container).add(title);
            queue(title);
        });
        return found;
    }
    function prepare(root, batch = initialize(root)) {
        batch.forEach(title => pending.delete(title));
        fitTitles(batch, true);
    }
    async function preload(root = document) {
        const request = {};
        preloadRequests.set(root, request);
        const batch = initialize(root);
        await globalThis.AuraPageLayout?.titleAssetsReady;
        if (preloadRequests.get(root) !== request) return;
        if (!document.fonts?.load) {
            prepare(root, batch);
            return;
        }
        const fonts = new Map();
        batch.forEach(title => {
            [title, ...title.querySelectorAll('span')].forEach(layer => {
                const style = getComputedStyle(layer);
                if (style.display === 'none' || !layer.textContent.trim()) return;
                const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
                if (!fonts.has(font)) fonts.set(font, new Set());
                for (const letter of layer.textContent) fonts.get(font).add(letter);
            });
        });
        await Promise.all([...fonts].map(([font, letters]) => {
            const text = [...letters].sort().join('');
            const key = `${font}\n${text}`;
            if (!fontRequests.has(key)) {
                fontRequests.set(key, document.fonts.load(font, text).catch(()=>[]).finally(() => fontRequests.delete(key)));
            }
            return fontRequests.get(key);
        }));
        if (preloadRequests.get(root) === request) prepare(root, batch);
    }
    function refresh() {
        fittedCardWidths = new WeakMap();
        titles.forEach(queue);
    }
    function observeTitles() {
        initialize();
        new MutationObserver(records => records.forEach(record => {
            // Directory batches already initialize their titles explicitly in preload().
            record.addedNodes.forEach(node => {
                if (node.nodeType === Node.ELEMENT_NODE && node.isConnected && !node.closest('.aura-card')) initialize(node);
            });
            record.removedNodes.forEach(node => {
                if (node.nodeType !== Node.ELEMENT_NODE || node.isConnected) return;
                if (node.matches('.wiki-title--aura')) queue(node);
                node.querySelectorAll('.wiki-title--aura').forEach(queue);
            });
        })).observe(document.body, { childList: true, subtree: true });
        new MutationObserver(refresh).observe(document.body, { attributes: true, attributeFilter: ['class'] });
        document.fonts?.ready.then(refresh);
        document.fonts?.addEventListener('loadingdone', refresh);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', observeTitles, { once: true });
    else observeTitles();
    globalThis.AuraTitleLayout = Object.freeze({ initialize, refresh, prepare, preload });
})();
