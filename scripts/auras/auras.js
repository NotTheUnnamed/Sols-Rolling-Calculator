(() => {
    'use strict';
    function styleTitle(element) {
        const tier = globalThis.AuraTiers?.resolve(element.dataset.auraTier, Number(element.dataset.auraRarity)) || 'basic';
        const markup = globalThis.WikiTitles?.aura(element.dataset.auraTitle, '', `rarity-tier-${tier}`);
        if (markup) element.innerHTML = markup;
        element.dataset.auraTitleRendered = 'true';
    }
    function prepareTitles(root) {
        globalThis.WikiTitles?.initializeEffects(root);
        return globalThis.AuraTitleLayout?.preload(root);
    }
    document.querySelectorAll('[data-aura-description]').forEach(description => {
        const toggle = description.closest('.aura-description')?.querySelector('[data-description-toggle]');
        if (!toggle) return;
        let expanded = false;
        function sizeDescription() {
            if (description.closest('[hidden]')) return;
            description.classList.remove('aura-description__text--collapsed');
            const fullHeight = description.getBoundingClientRect().height;
            const collapsedHeight = Number.parseFloat(getComputedStyle(description).lineHeight) * 3;
            toggle.hidden = fullHeight <= collapsedHeight + 1;
            description.classList.toggle('aura-description__text--collapsed', !expanded && !toggle.hidden);
        }
        toggle.addEventListener('click', () => {
            expanded = !expanded;
            toggle.setAttribute('aria-expanded', String(expanded));
            toggle.textContent = expanded ? 'Show Less' : 'Show More';
            sizeDescription();
        });
        let lastWidth = 0;
        new ResizeObserver(([entry]) => {
            if (entry.contentRect.width === lastWidth) return;
            lastWidth = entry.contentRect.width;
            sizeDescription();
        }).observe(description);
        document.fonts?.ready.then(sizeDescription);
        description.closest('.aura-version-panel')?.addEventListener('aura-version-change', sizeDescription);
        sizeDescription();
    });
    const list = document.getElementById('aura-list');
    if (!list) {
        document.querySelectorAll('[data-aura-title]').forEach(styleTitle);
        globalThis.AuraPageLayout.titlesReady = prepareTitles(document);
        return;
    }
    const rows = JSON.parse(document.getElementById('aura-directory-data').textContent);
    const template = document.getElementById('aura-card-template').content.firstElementChild;
    const cards = new Map();
    function cardFor(entry) {
        if (cards.has(entry)) return cards.get(entry);
        const card = template.cloneNode(true);
        card.dataset.name = entry.name;
        const link = card.querySelector('a');
        link.href = `./${entry.slug}/`;
        link.setAttribute('aria-label', `${entry.name} aura details`);
        const title = card.querySelector('[data-aura-title]');
        title.dataset.auraTitle = title.textContent = entry.name;
        title.dataset.auraTier = entry.tier;
        title.dataset.auraRarity = entry.rarity ?? '';
        styleTitle(title);
        // These two fragments are escaped and formatted by the directory builder.
        card.querySelector('.resource-link__category').innerHTML = entry.categoryHtml;
        card.querySelector('.aura-row__location').innerHTML = entry.locationHtml;
        card.querySelector('.aura-row__rarity').textContent = entry.rarityText;
        const native = card.querySelector('.aura-row__native');
        if (entry.nativeRarity) native.textContent = `Native: ${entry.nativeRarity}`;
        else native.remove();
        cards.set(entry, card);
        return card;
    }
    const titlePreload = document.createElement('ol');
    titlePreload.className = `${list.className} aura-title-preload`;
    titlePreload.dataset.auraTitlePreload = '';
    titlePreload.setAttribute('aria-hidden', 'true');
    titlePreload.inert = true;
    list.after(titlePreload);
    new ResizeObserver(([entry]) => { titlePreload.style.width = `${entry.contentRect.width}px`; }).observe(list);
    let preloadRequest = 0;
    const sort = document.getElementById('aura-sort');
    const search = document.getElementById('aura-search');
    const count = document.getElementById('aura-result-count');
    const empty = document.getElementById('aura-empty');
    const filters = [...document.querySelectorAll('[data-aura-filter]')];
    const parameters = new URL(location.href).searchParams;
    const filterParameters = {'aura-biome':'biome','aura-kind':'type','aura-event':'event','aura-tier':'tier'};
    const pagination = [...document.querySelectorAll('[data-aura-pagination]')];
    let pageSize = globalThis.AuraDirectoryPreferences?.getPageSize() || 18;
    const requestedPage = Number(parameters.get('page'));
    let page = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    let totalPages = 1;
    const requestedSize = Number(parameters.get('size'));
    if (Number.isInteger(requestedSize) && requestedSize >= 9 && requestedSize <= 90 && requestedSize % 3 === 0) {
        pageSize = requestedSize;
        globalThis.AuraDirectoryPreferences?.usePageSize(pageSize);
    }
    const requestedScroll = Number(parameters.get('scroll'));
    const savedScroll = Number.isFinite(requestedScroll) && requestedScroll > 0 ? requestedScroll : 0;
    search.value = parameters.get('q') || '';
    if ([...sort.options].some(option => option.value === parameters.get('sort'))) sort.value = parameters.get('sort');
    filters.forEach(select => {
        const values = parameters.getAll(filterParameters[select.id]);
        const validValues = values.filter(value => value && [...select.options].some(option => option.value === value));
        [...select.options].forEach(option => { option.selected = option.value ? validValues.includes(option.value) : !validValues.length; });
    });
    try { sessionStorage.removeItem('solsRollingCalculator:auraDirectory'); } catch {}
    globalThis.InterfaceSelects?.initialize('aura-sort');
    filters.forEach(select => globalThis.InterfaceSelects?.initialize(select.id));
    const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true, ignorePunctuation: true });
    const alphabetical = (a, b) => collator.compare(a.name, b.name);
    // The build already writes the default order, including tier groups and ties.
    const orderCache = new Map([['rarity-ascending', rows]]);
    let matches = rows;
    let displayedRows = null;
    let searchFrame = null;
    function syncURL(scroll = 0) {
        const url = new URL(location.href);
        url.pathname = url.pathname.replace(/\/index(?:\.html)?$/i, '/').replace(/\/?$/, '/');
        const set = (key,value) => { if(value) url.searchParams.set(key,String(value)); else url.searchParams.delete(key); };
        set('q',search.value); set('sort',sort.value==='rarity-ascending'?'':sort.value);
        set('page',page>1?page:''); set('size',pageSize);
        set('scroll',scroll>0?Math.round(scroll):'');
        filters.forEach(select => {
            const key=filterParameters[select.id];url.searchParams.delete(key);
            [...select.selectedOptions].forEach(option=>{if(option.value)url.searchParams.append(key,option.value);});
        });
        try { history.replaceState(history.state,'',url.href); } catch {}
        globalThis.AuraVideoPlayer?.syncAddress(url.href);
        return url.pathname+url.search;
    }
    function updateBackground() {
        const biomes = [...document.getElementById('aura-biome').selectedOptions].filter(option => option.value);
        const timeOptions = biomes.filter(option => /^(?:Daytime|Nighttime)$/i.test(option.value));
        const biomeOptions = biomes.filter(option => !timeOptions.includes(option));
        const backgroundOption = biomeOptions.length === 1 ? biomeOptions[0]
            : !biomeOptions.length && timeOptions.length === 1 ? timeOptions[0] : null;
        const time = backgroundOption?.value === 'The Radiant Forest' ? 'night'
            : timeOptions.length === 1 ? (/^Nighttime$/i.test(timeOptions[0].value) ? 'night' : 'day') : '';
        globalThis.AuraBackground?.show(backgroundOption?.dataset.background || document.body.dataset.auraBackground || '', backgroundOption?.dataset.music || '', time);
    }
    function filterRows() {
        const order = sort.value;
        if (!orderCache.has(order)) orderCache.set(order, rows.slice().sort((a, b) => {
            if (order === 'alphabetical') return alphabetical(a, b);
            if (order === 'alphabetical-descending') return alphabetical(b, a);
            return b.sortGroup - a.sortGroup || (b.rarity ?? -1) - (a.rarity ?? -1) || alphabetical(a, b);
        }));
        const sorted = orderCache.get(order);
        const terms = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const active = filters.map(select => ({
            id: select.id, values: [...select.selectedOptions].map(option => option.value).filter(Boolean)
        })).filter(filter => filter.values.length);
        if (!terms.length && !active.length) return sorted;
        return sorted.filter(row => terms.every(term => row.search.includes(term))
            && active.every(({ id, values }) => values.some(value => {
                if (id === 'aura-biome') return row.biomes.includes(value);
                if (id === 'aura-kind') return row.kind === value;
                if (id === 'aura-event') return value === 'none' ? !row.events.length : row.events.includes(value);
                return row.tier === value;
            })));
    }
    function update({restore=false} = {}) {
        totalPages = Math.max(1, Math.ceil(matches.length / pageSize));
        page = Math.min(page, totalPages);
        const offset = (page - 1) * pageSize;
        const visible = matches.slice(offset, offset + pageSize).map(cardFor);
        const neighbors = matches.slice(Math.max(0, offset - pageSize), offset).concat(matches.slice(offset + pageSize, offset + 2 * pageSize));
        visible.forEach((row, index) => {
            const position = row.querySelector('.aura-row__index');
            const number = String(offset + index + 1).padStart(3, '0');
            if (position.textContent !== number) position.textContent = number;
        });
        if (list.start !== offset + 1) list.start = offset + 1;
        if (!displayedRows || displayedRows.length !== visible.length || visible.some((row, index) => row !== displayedRows[index])) {
            titlePreload.dataset.preloadState = 'loading';
            titlePreload.replaceChildren();
            list.replaceChildren(...visible);
            displayedRows = visible;
            globalThis.AuraPageLayout.titlesReady = prepareTitles(list);
        }
        const ticket = ++preloadRequest;
        Promise.resolve(globalThis.AuraPageLayout?.titlesReady).then(() => {
            const warmNeighbors = async () => {
                if (ticket !== preloadRequest) return;
                const buffered = neighbors.map(cardFor);
                const keep = new Set([...visible, ...buffered]);
                for (const [entry, card] of cards) if (!keep.has(card)) cards.delete(entry);
                if (buffered.length === titlePreload.children.length && buffered.every((row, index) => row === titlePreload.children[index])) {
                    titlePreload.dataset.preloadState = 'ready';
                    return;
                }
                titlePreload.style.width = `${list.getBoundingClientRect().width}px`;
                titlePreload.dataset.preloadState = 'loading';
                titlePreload.replaceChildren(...buffered);
                await prepareTitles(titlePreload);
                if (ticket === preloadRequest) titlePreload.dataset.preloadState = 'ready';
            };
            if (typeof requestIdleCallback === 'function') requestIdleCallback(warmNeighbors, { timeout: 500 });
            else setTimeout(warmNeighbors, 0);
        });
        count.textContent = matches.length ? `Showing ${offset + 1}–${offset + visible.length} of ${matches.length} auras${matches.length < rows.length ? ` (${rows.length} total)` : ''}` : `0 of ${rows.length} auras`;
        empty.hidden = matches.length !== 0;
        pagination.forEach(nav => {
            nav.hidden = totalPages <= 1;
            nav.querySelector('[data-page-step="-1"]').disabled = page === 1;
            nav.querySelector('[data-page-step="1"]').disabled = page === totalPages;
            nav.querySelector('[data-page-status]').textContent = `Page ${page} of ${totalPages} · ${pageSize} per page`;
            const numbers = [...new Set([1, page - 1, page, page + 1, totalPages])].filter(number => number >= 1 && number <= totalPages).sort((a, b) => a - b);
            const buttons = [];
            numbers.forEach((number, index) => {
                if (index && number - numbers[index - 1] > 1) {
                    const gap = document.createElement('span');
                    gap.className = 'directory-page-gap'; gap.textContent = '…'; gap.setAttribute('aria-hidden', 'true'); buttons.push(gap);
                }
                const button = document.createElement('button');
                button.className = 'interface-button interface-button--ghost'; button.type = 'button';
                button.dataset.pageNumber = number; button.textContent = number;
                button.setAttribute('aria-label', `Aura page ${number}`);
                if (number === page) button.setAttribute('aria-current', 'page');
                buttons.push(button);
            });
            nav.querySelector('[data-page-buttons]').replaceChildren(...buttons);
        });
        const returnURL=syncURL(restore?savedScroll:0);
        visible.forEach(row=>{
            const link=row.querySelector('a.aura-page-link'),target=new URL(link.href);
            target.searchParams.set('return',returnURL);link.href=target.href;
        });
    }
    function resetPage() {
        if (searchFrame !== null) cancelAnimationFrame(searchFrame);
        searchFrame = null;
        page = 1;
        matches = filterRows();
        update();
    }
    sort.addEventListener('change', resetPage);
    search.addEventListener('input', () => {
        if (searchFrame === null) searchFrame = requestAnimationFrame(resetPage);
    });
    filters.forEach(select => select.addEventListener('change', () => {
        if (select.id === 'aura-biome') updateBackground();
        resetPage();
    }));
    pagination.forEach(nav => nav.addEventListener('click', event => {
        const button = event.target.closest('button');
        if (!button || button.disabled) return;
        const next = button.dataset.pageNumber ? Number(button.dataset.pageNumber) : page + Number(button.dataset.pageStep);
        if (!Number.isInteger(next) || next === page || next < 1 || next > totalPages) return;
        page = next; update();
        count.focus({ preventScroll: true }); count.scrollIntoView({ block: 'start' });
    }));
    document.addEventListener('aura-page-size-change', event => {
        if (event.detail.pageSize === pageSize) return;
        pageSize = event.detail.pageSize; resetPage();
    });
    document.getElementById('aura-clear-filters').addEventListener('click', () => {
        search.value = '';
        filters.forEach(select => { select.value = ''; globalThis.InterfaceSelects?.refresh(select.id); });
        updateBackground();
        resetPage();
    });
    function rememberReturn(event) {
        const link=event.target.closest('a.aura-page-link');
        if(!link||!list.contains(link)) return;
        const target=new URL(link.href);target.searchParams.set('return',syncURL(window.scrollY));link.href=target.href;
    }
    list.addEventListener('pointerdown',rememberReturn);
    list.addEventListener('click',rememberReturn);
    list.addEventListener('auxclick',rememberReturn);
    window.addEventListener('pagehide',()=>syncURL(window.scrollY));
    updateBackground();
    matches = filterRows();
    update({restore:true});
    if (savedScroll > 0) {
        let cancelled=false;
        const cancel=()=>{cancelled=true;};
        const cancelKey=event=>{if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key))cancel();};
        window.addEventListener('wheel',cancel,{once:true,passive:true});
        window.addEventListener('touchstart',cancel,{once:true,passive:true});
        window.addEventListener('pointerdown',cancel,{once:true});
        window.addEventListener('keydown',cancelKey);
        const restore=()=>{if(!cancelled)window.scrollTo(0,savedScroll);};
        Promise.resolve(globalThis.AuraPageLayout?.ready).then(()=>requestAnimationFrame(restore));
        Promise.all([globalThis.AuraPageLayout?.ready,globalThis.AuraPageLayout?.titlesReady]).then(()=>requestAnimationFrame(()=>{
            restore();
            window.removeEventListener('wheel',cancel);window.removeEventListener('touchstart',cancel);
            window.removeEventListener('pointerdown',cancel);window.removeEventListener('keydown',cancelKey);
        }));
    }
})();
