(function (global) {
    'use strict';

    const LARGE_ROLL_WARNING_THRESHOLD = 999999999;
    const OVERLAY_TRANSITION_FALLBACK_MS = 320;

    function initializeFloatingMasthead() {
        const header = document.querySelector('.interface-shell > .masthead-console');
        if (!header || typeof IntersectionObserver !== 'function' || typeof ResizeObserver !== 'function') return;

        const slot = document.createElement('div');
        slot.className = 'masthead-slot';
        const spacer = document.createElement('span');
        spacer.className = 'masthead-spacer';
        spacer.setAttribute('aria-hidden', 'true');
        header.parentElement.before(slot, spacer);
        slot.append(header);

        const floatingClass = 'masthead-slot--floating';
        const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
        const root = document.documentElement;
        let initialized = false;
        let transition;
        let previousWidth;
        let resizeFrame;

        function setScrollOffset(bounds) {
            const offset = bounds.bottom + 12;
            const scrollOffset = root.classList.contains('simulator-tabbed') ? offset : Math.ceil(offset);
            root.style.setProperty('--masthead-scroll-offset', `${scrollOffset}px`);
        }

        function animateMasthead(from, to, floating) {
            const scale = to.width / header.offsetWidth || 1;
            const top = floating ? Math.max(0, Math.min(from.top, to.top)) : from.bottom - to.height;
            const start = { transform: `translateY(${(top - to.top) / scale}px)` };
            const end = { transform: 'none' };
            if (floating) {
                start.height = `${(Math.max(from.bottom, to.bottom) - top) / scale}px`;
                end.height = `${to.height / scale}px`;
            }
            return header.animate([start, end], { duration: 240, easing: 'cubic-bezier(0.2, 0.75, 0.25, 1)' });
        }

        function setFloating(floating) {
            const animate = initialized && typeof header.animate === 'function' && !reduceMotion.matches
                && !document.body.matches('.reduce-motion, .quality-no-ui-animations');
            initialized = true;
            if (floating === slot.classList.contains(floatingClass)) return;

            const previousBounds = animate ? header.getBoundingClientRect() : null;
            transition?.cancel();
            slot.classList.toggle(floatingClass, floating);
            root.classList.toggle('masthead-is-floating', floating);
            const bounds = header.getBoundingClientRect();
            if (floating) setScrollOffset(bounds);
            else root.style.removeProperty('--masthead-scroll-offset');
            if (previousBounds) transition = animateMasthead(previousBounds, bounds, floating);
        }

        const visibility = new IntersectionObserver(([entry]) => {
            if (!entry.rootBounds || root.classList.contains('simulator-tabbed')) return;
            setFloating(!entry.isIntersecting && entry.boundingClientRect.bottom <= entry.rootBounds.top);
        }, { rootMargin: '-96px 0px 0px' });

        function setSpacerHeight(height) {
            if (height <= 0) return;
            const size = `${height}px`;
            const previous = spacer.style.getPropertyValue('--masthead-expanded-size');
            if (previous === size) return;
            spacer.style.setProperty('--masthead-expanded-size', size);
            if (!previous) visibility.observe(spacer);
        }

        if (document.getElementById('simulatorScroll')) {
            document.addEventListener('simulator-layout-change', () => {
                transition?.cancel();
                slot.classList.remove(floatingClass);
                root.classList.remove('masthead-is-floating');
                if (root.classList.contains('simulator-tabbed')) {
                    visibility.unobserve(spacer);
                    setScrollOffset(header.getBoundingClientRect());
                    return;
                }
                root.style.removeProperty('--masthead-scroll-offset');
                setSpacerHeight(header.offsetHeight);
                visibility.observe(spacer);
            });
        }

        new ResizeObserver(() => {
            if (resizeFrame) return;
            resizeFrame = requestAnimationFrame(() => {
                resizeFrame = 0;
                if (root.classList.contains('simulator-tabbed')) {
                    setScrollOffset(header.getBoundingClientRect());
                    return;
                }
                const width = header.offsetWidth;
                if (!slot.classList.contains(floatingClass)) {
                    setSpacerHeight(header.offsetHeight);
                    root.style.removeProperty('--masthead-scroll-offset');
                } else {
                    if (width !== previousWidth) {
                        transition?.cancel();
                        slot.classList.remove(floatingClass);
                        setSpacerHeight(header.offsetHeight);
                        slot.classList.add(floatingClass);
                    }
                    if (transition?.playState !== 'running') setScrollOffset(header.getBoundingClientRect());
                }
                previousWidth = width;
            });
        }).observe(header, { box: 'border-box' });
    }

    function initializePopupConsoleChrome(root = document) {
        if (!root || typeof root.querySelectorAll !== 'function') {
            return;
        }

        const popupConfigs = {
            settings: { code: 'CONFIG', label: 'Settings interface', icon: 'fa-sliders' },
            filter: { code: 'FILTER', label: 'Result controls', icon: 'fa-filter' },
            archive: { code: 'ARCHIVE', label: 'Update records', icon: 'fa-clock-rotate-left' },
            notice: { code: 'NOTICE', label: 'System prompt', icon: 'fa-triangle-exclamation' }
        };

        root.querySelectorAll('.surface--modal').forEach((modal, index) => {
            if (modal.querySelector(':scope > .popup-console__rail')) {
                return;
            }

            const overlayId = modal.closest('.modal-overlay, .cutscene-warning-overlay')?.id || '';
            let kind = 'notice';
            if (modal.classList.contains('changelog-modal')) {
                kind = 'archive';
            } else if (/audioSettings|qualityPreferences|rollingSettings/i.test(overlayId)) {
                kind = 'settings';
            } else if (/Filter/i.test(overlayId)) {
                kind = 'filter';
            }

            const config = popupConfigs[kind];
            const rail = document.createElement('div');
            const railCode = document.createElement('span');
            const railState = document.createElement('span');
            const railIcon = document.createElement('i');

            modal.dataset.popupKind = kind;
            rail.className = 'popup-console__rail';
            rail.setAttribute('aria-hidden', 'true');
            railCode.className = 'popup-console__rail-code';
            railCode.textContent = `${config.code} // ${String(index + 1).padStart(2, '0')}`;
            railState.className = 'popup-console__rail-state';
            railIcon.className = `fa-solid ${config.icon}`;
            railState.appendChild(railIcon);
            railState.append(` ${config.label}`);
            rail.append(railCode, railState);
            modal.prepend(rail);
        });
    }

    function revealOverlay(overlay) {
        if (!overlay) {
            return;
        }

        overlay.removeAttribute('hidden');
        overlay.removeAttribute('aria-hidden');
        overlay.style.display = '';
        overlay.removeAttribute('data-closing');

        const makeVisible = () => {
            overlay.setAttribute('data-visible', 'true');
        };

        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(makeVisible);
        } else {
            makeVisible();
        }
    }

    function concealOverlay(overlay, { onHidden } = {}) {
        if (!overlay) {
            if (typeof onHidden === 'function') {
                onHidden();
            }
            return;
        }

        let completed = false;

        const finalize = () => {
            if (completed) {
                return;
            }
            completed = true;
            overlay.setAttribute('hidden', '');
            overlay.setAttribute('aria-hidden', 'true');
            overlay.style.display = 'none';
            overlay.removeAttribute('data-visible');
            overlay.removeAttribute('data-closing');
            if (typeof onHidden === 'function') {
                onHidden();
            }
        };

        if (overlay.hasAttribute('hidden')) {
            finalize();
            return;
        }

        if (global.appState && global.appState.reduceMotion) {
            finalize();
            return;
        }

        let fallbackId = null;

        const clearListeners = () => {
            overlay.removeEventListener('transitionend', handleTransitionEnd);
            if (fallbackId !== null && typeof window !== 'undefined' && typeof window.clearTimeout === 'function') {
                window.clearTimeout(fallbackId);
            }
        };

        const handleTransitionEnd = event => {
            if (event.target === overlay && event.propertyName === 'opacity') {
                clearListeners();
                finalize();
            }
        };

        overlay.addEventListener('transitionend', handleTransitionEnd);

        if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
            fallbackId = window.setTimeout(() => {
                clearListeners();
                finalize();
            }, OVERLAY_TRANSITION_FALLBACK_MS);
        }

        overlay.setAttribute('data-closing', 'true');
        overlay.removeAttribute('data-visible');
    }

    const largeRollWarningManager = (() => {
        let pendingAction = null;

        const getOverlay = () => document.getElementById('rollWarningOverlay');

        function hideOverlay() {
            const overlay = getOverlay();
            if (!overlay) {
                return;
            }
            concealOverlay(overlay, {
                onHidden: () => {
                    overlay.removeAttribute('data-roll-count');
                }
            });
        }

        function focusPrimaryAction() {
            const confirmButton = document.getElementById('rollWarningConfirm');
            if (!confirmButton || typeof confirmButton.focus !== 'function') {
                return;
            }
            try {
                confirmButton.focus({ preventScroll: true });
            } catch (error) {
                confirmButton.focus();
            }
        }

        return {
            prompt(total, action) {
                pendingAction = typeof action === 'function' ? action : null;
                const overlay = getOverlay();
                if (!overlay) {
                    if (pendingAction) {
                        const next = pendingAction;
                        pendingAction = null;
                        next();
                    }
                    return false;
                }

                overlay.dataset.rollCount = `${total}`;
                const countNode = document.getElementById('rollWarningCount');
                if (countNode) {
                    countNode.textContent = global.formatWithCommas
                        ? global.formatWithCommas(total)
                        : `${total}`;
                }

                revealOverlay(overlay);
                focusPrimaryAction();
                return true;
            },
            confirm() {
                const action = pendingAction;
                pendingAction = null;
                hideOverlay();
                if (typeof action === 'function') {
                    action();
                }
            },
            cancel() {
                pendingAction = null;
                hideOverlay();
            },
            hide: hideOverlay,
            isVisible() {
                const overlay = getOverlay();
                return Boolean(overlay && !overlay.hasAttribute('hidden'));
            }
        };
    })();

    global.LARGE_ROLL_WARNING_THRESHOLD = LARGE_ROLL_WARNING_THRESHOLD;
    global.OVERLAY_TRANSITION_FALLBACK_MS = OVERLAY_TRANSITION_FALLBACK_MS;
    global.revealOverlay = revealOverlay;
    global.concealOverlay = concealOverlay;
    global.largeRollWarningManager = largeRollWarningManager;
    global.initializePopupConsoleChrome = initializePopupConsoleChrome;

    if (typeof document !== 'undefined') {
        const issueButton = document.getElementById('issueGuideButton');
        const issueGuide = document.getElementById('issueGuideDialog');
        if (issueButton) {
            const tooltipAnchor = issueButton.parentElement;
            const positionTooltip = event => {
                const { left, width } = tooltipAnchor.getBoundingClientRect();
                const percentPerPixel = 100 / width;
                const spaceToEdge = Math.min(event.clientX, document.documentElement.clientWidth - event.clientX);
                tooltipAnchor.style.setProperty('--issue-tooltip-x', `${(event.clientX - left) * percentPerPixel}%`);
                tooltipAnchor.style.setProperty('--issue-tooltip-max-width', `${2 * spaceToEdge * percentPerPixel}%`);
            };
            issueButton.addEventListener('pointerenter', positionTooltip);
            issueButton.addEventListener('pointermove', positionTooltip);
            issueButton.addEventListener('click', () => issueGuide?.showModal());
        }

        if (issueGuide && !('closedBy' in issueGuide)) {
            let pressedBackdrop = false;
            const isBackdrop = event => {
                if (event.target !== issueGuide) return false;
                const { left, right, top, bottom } = issueGuide.getBoundingClientRect();
                return event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom;
            };
            issueGuide.addEventListener('pointerdown', event => {
                pressedBackdrop = isBackdrop(event);
            });
            issueGuide.addEventListener('click', event => {
                if (pressedBackdrop && isBackdrop(event)) issueGuide.close();
                pressedBackdrop = false;
            });
        }

        const initialize = () => {
            if (global.AuraPageLayout?.ready) {
                global.AuraPageLayout.ready.then(ready => { if (ready) initializeFloatingMasthead(); });
            } else {
                initializeFloatingMasthead();
            }
            initializePopupConsoleChrome();
        };
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', initialize, { once: true });
        } else {
            initialize();
        }
    }
})(typeof window !== 'undefined' ? window : globalThis);
