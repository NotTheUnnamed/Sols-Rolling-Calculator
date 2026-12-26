(() => {
    'use strict';

    const dock = document.getElementById('simulatorDock');
    if (!dock) return;

    const root = document.documentElement;
    const layout = matchMedia('(max-width: 900px), (orientation: portrait), (max-width: 1024px) and (pointer: coarse), (max-height: 520px) and (pointer: coarse)');
    const shell = dock.closest('.interface-shell');
    const tablist = dock.querySelector('[role="tablist"]');
    const rollSlot = document.getElementById('simulatorDockRoll');
    const rollAnchor = document.getElementById('rollTriggerDockAnchor');
    const rollControls = rollAnchor.nextElementSibling;
    const snowflake = document.getElementById('snowflake-launcher');
    const eventLaunchers = document.querySelector('.event-launchers');
    const anniversary = document.getElementById('anniversary-launcher');
    const actions = document.getElementById('simulatorDockActions');
    const deck = document.getElementById('simulatorScroll');

    shell.before(dock);

    function move(element, parent, before = null) {
        if (typeof parent.moveBefore === 'function') parent.moveBefore(element, before);
        else parent.insertBefore(element, before);
    }

    function placement(element) {
        const anchor = document.createTextNode('');
        element.before(anchor);
        return {
            element,
            restore() { move(element, anchor.parentElement, anchor.nextSibling); }
        };
    }

    const snowflakePlacement = snowflake ? placement(snowflake) : null;
    const eventPlacement = eventLaunchers ? placement(eventLaunchers) : null;
    const anniversaryPlacement = anniversary ? placement(anniversary) : null;
    const pages = [...tablist.querySelectorAll('[data-simulator-tab]')].map(tab => {
        const name = tab.dataset.simulatorTab;
        const content = document.querySelector(`[data-simulator-view="${name}"]`);
        const related = [...document.querySelectorAll(`[data-simulator-related="${name}"]`)];
        const panel = document.createElement('div');
        panel.id = tab.getAttribute('aria-controls');
        panel.className = 'simulator-page';
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', tab.id);
        panel.tabIndex = 0;
        deck.append(panel);
        return { tab, panel, placements: [content, ...related].map(placement), scroll: 0, visited: false };
    });

    let active = false;
    let current = pages[0];
    let desktopScroll = 0;

    function renderPage() {
        for (const page of pages) {
            const selected = page === current;
            page.panel.hidden = !selected;
            page.tab.setAttribute('aria-selected', String(selected));
            page.tab.tabIndex = selected ? 0 : -1;
        }

        if (!current.visited) {
            const credits = current.panel.querySelector('.footer-credits');
            if (credits) credits.open = true;
            current.visited = true;
        }

        deck.scrollTo({ top: current.scroll, behavior: 'instant' });
    }

    function selectPage(page) {
        if (page === current) return;
        const focusWasInPage = current.panel.contains(document.activeElement);
        current.scroll = deck.scrollTop;
        current = page;
        renderPage();
        if (focusWasInPage) page.tab.focus({ preventScroll: true });
    }

    function syncLayout() {
        if (active === layout.matches) return;
        const focused = document.activeElement;
        if (active) current.scroll = deck.scrollTop;
        else desktopScroll = window.scrollY;
        active = layout.matches;
        root.classList.toggle('simulator-tabbed', active);

        if (active) {
            current = pages.find(page => page.placements.some(({ element }) => element.contains(focused))) || current;
            for (const { panel, placements } of pages) {
                for (const { element } of placements) move(element, panel);
            }
            if (snowflake) move(snowflake, actions, rollSlot);
            if (eventLaunchers) move(eventLaunchers, actions);
            if (anniversary) move(anniversary, dock);
            move(rollControls, rollSlot);
            deck.hidden = false;
            dock.hidden = false;
            root.style.setProperty('--simulator-dock-height', `${dock.getBoundingClientRect().height}px`);
            renderPage();
        } else {
            move(rollControls, rollAnchor.parentElement, rollAnchor.nextSibling);
            snowflakePlacement?.restore();
            eventPlacement?.restore();
            anniversaryPlacement?.restore();
            for (const page of pages) page.placements.forEach(({ restore }) => restore());
            deck.hidden = true;
            dock.hidden = true;
            root.style.removeProperty('--simulator-dock-height');
            window.scrollTo({ top: desktopScroll, behavior: 'instant' });
        }

        if (focused !== document.activeElement && focused?.getClientRects().length) {
            focused.focus({ preventScroll: true });
        }
        document.dispatchEvent(new Event('simulator-layout-change'));
    }

    window.SimulatorTabs = {
        get active() { return active; },
        get scrollElement() { return active ? deck : null; },
        showFor(target) {
            if (!active || !target) return false;
            const page = pages.find(({ panel }) => panel.contains(target));
            if (!page) return false;
            selectPage(page);
            return true;
        }
    };

    const metadata = document.querySelector('.masthead-console__metadata');
    for (const [name, label] of [['resources', 'Support'], ['credits', 'Donors']]) {
        const page = pages.find(({ tab }) => tab.dataset.simulatorTab === name);
        if (!metadata || !page) continue;
        const shortcut = document.createElement('button');
        shortcut.type = 'button';
        shortcut.className = 'simulator-support-shortcut';
        shortcut.dataset.supportPage = name;
        shortcut.textContent = label;
        shortcut.setAttribute('aria-controls', page.panel.id);
        shortcut.addEventListener('click', () => {
            selectPage(page);
            deck.scrollTo({ top: 0, behavior: 'instant' });
            page.panel.focus({ preventScroll: true });
        });
        metadata.append(shortcut);
    }

    pages.forEach((page, index) => {
        page.tab.addEventListener('click', () => selectPage(page));
        page.tab.addEventListener('keydown', event => {
            let nextIndex;
            switch (event.key) {
                case 'ArrowLeft': nextIndex = (index - 1 + pages.length) % pages.length; break;
                case 'ArrowRight': nextIndex = (index + 1) % pages.length; break;
                case 'Home': nextIndex = 0; break;
                case 'End': nextIndex = pages.length - 1; break;
                default: return;
            }
            event.preventDefault();
            const nextPage = pages[nextIndex];
            selectPage(nextPage);
            nextPage.tab.focus({ preventScroll: true });
        });
    });

    new ResizeObserver(() => {
        if (!active) return;
        requestAnimationFrame(() => {
            if (active) root.style.setProperty('--simulator-dock-height', `${dock.getBoundingClientRect().height}px`);
        });
    }).observe(dock, { box: 'border-box' });
    layout.addEventListener('change', syncLayout);
    syncLayout();
})();
