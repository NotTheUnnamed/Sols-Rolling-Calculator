(() => {
    'use strict';

    function bind(selects, preview) {
        const popup = document.getElementById('snowflake-choice-dialog');
        if (typeof popup?.showModal !== 'function') return { refresh() {}, close() {} };

        const title = document.getElementById('snowflake-choice-title');
        const options = document.getElementById('snowflake-choice-options');
        const search = document.getElementById('snowflake-choice-search');
        const empty = document.getElementById('snowflake-choice-empty');
        const thumbnails = new WeakMap();
        let activeField = null;
        let activeOption = null;
        let groups = [];

        function thumbnail(select, option) {
            if (!thumbnails.has(option)) thumbnails.set(option, preview(select, option));
            const tile = document.createElement('span');
            tile.className = 'snowflake-choice__thumbnail';
            tile.setAttribute('aria-hidden', 'true');
            const image = thumbnails.get(option);
            if (image) tile.append(image.cloneNode(true));
            return tile;
        }

        const fields = selects.map(select => {
            const nativeLabel = select.closest('label');
            const label = [...nativeLabel.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
            const name = label.textContent.trim();
            const field = document.createElement('div');
            field.className = 'snowflake-editor__select';
            const caption = document.createElement('span');
            caption.id = `snowflake-choice-label-${select.name || 'preset'}`;
            caption.textContent = name;
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'snowflake-choice__trigger';
            button.setAttribute('aria-haspopup', 'dialog');
            button.setAttribute('aria-controls', popup.id);
            button.setAttribute('aria-expanded', 'false');
            const value = document.createElement('span');
            value.id = `${caption.id}-value`;
            value.className = 'snowflake-choice__value';
            button.setAttribute('aria-labelledby', `${caption.id} ${value.id}`);
            button.append(value);
            field.append(caption, button);
            nativeLabel.after(field);
            nativeLabel.hidden = true;

            const entry = { select, name, button, value, current: null };
            button.addEventListener('click', () => open(entry));
            return entry;
        });

        function refresh() {
            for (const field of fields) {
                if (field.button.disabled !== field.select.disabled) field.button.disabled = field.select.disabled;
                const option = field.select.selectedOptions[0];
                if (!option || field.current === option) continue;
                field.current = option;
                field.value.textContent = option.label;
                field.button.replaceChildren(thumbnail(field.select, option), field.value);
            }
        }

        function createGroup(select, label, entries) {
            const group = document.createElement('div');
            group.className = 'snowflake-choice__group';
            if (label) {
                const heading = document.createElement('h3');
                heading.className = 'snowflake-choice__group-title';
                heading.id = `snowflake-choice-group-${options.childElementCount}`;
                heading.textContent = label;
                group.setAttribute('role', 'group');
                group.setAttribute('aria-labelledby', heading.id);
                group.append(heading);
            }
            const rows = entries.filter(option => !option.disabled && !option.hidden).map(option => {
                const button = document.createElement('button');
                button.type = 'button';
                button.tabIndex = -1;
                button.className = 'snowflake-choice__option';
                button.dataset.value = option.value;
                button.setAttribute('role', 'option');
                button.setAttribute('aria-selected', String(option.selected));
                const text = document.createElement('span');
                text.textContent = option.label;
                button.append(thumbnail(select, option), text);
                group.append(button);
                return { button, searchText: `${label} ${option.label}`.toLowerCase() };
            });

            if (rows.length) {
                options.append(group);
                groups.push({ group, rows });
            }
        }

        function setActiveOption(button, focus = false) {
            if (activeOption) activeOption.tabIndex = -1;
            activeOption = button;
            if (button) {
                button.tabIndex = 0;
                if (focus) button.focus();
            }
        }

        function open(field) {
            const { select } = field;
            activeField = field;
            title.textContent = field.name;
            search.value = '';
            empty.hidden = true;
            groups = [];
            options.replaceChildren();
            const children = [...select.children];
            const categories = children.filter(child => child.tagName === 'OPTGROUP' && !child.disabled);
            createGroup(select, categories.length ? 'Basic options' : '', children.filter(child => child.tagName === 'OPTION'));
            for (const category of categories) createGroup(select, category.label, [...category.children]);

            const buttons = groups.flatMap(({ rows }) => rows.map(row => row.button));
            search.closest('label').hidden = buttons.length < 12;
            search.placeholder = select.dataset.snowflakePattern ? 'Search patterns…' : 'Search options…';
            field.button.setAttribute('aria-expanded', 'true');
            popup.showModal();
            setActiveOption(buttons.find(button => button.dataset.value === select.value) || buttons[0], true);
        }

        search.addEventListener('input', () => {
            const tokens = search.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
            const matches = [];
            for (const { group, rows } of groups) {
                let hasMatch = false;
                for (const { button, searchText } of rows) {
                    button.hidden = !tokens.every(token => searchText.includes(token));
                    if (!button.hidden) { hasMatch = true; matches.push(button); }
                }
                group.hidden = !hasMatch;
            }
            empty.hidden = matches.length > 0;
            if (!matches.includes(activeOption)) setActiveOption(matches[0]);
        });

        popup.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                popup.close();
                return;
            }
            const fromSearch = event.target === search;
            if (!fromSearch && !options.contains(event.target)) return;
            if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
            if (fromSearch && (event.key === 'Home' || event.key === 'End')) return;
            const buttons = groups.flatMap(({ rows }) => rows.map(row => row.button)).filter(button => !button.hidden);
            if (!buttons.length) return;
            event.preventDefault();
            const index = buttons.indexOf(document.activeElement);
            const last = buttons.length - 1;
            let next;
            if (event.key === 'Home') next = 0;
            else if (event.key === 'End') next = last;
            else if (index < 0) next = event.key === 'ArrowDown' ? 0 : last;
            else next = Math.min(last, Math.max(0, index + (event.key === 'ArrowDown' ? 1 : -1)));
            setActiveOption(buttons[next], true);
        });

        options.addEventListener('click', event => {
            const button = event.target.closest('[role="option"]');
            if (!button || !activeField) return;
            const { select } = activeField;
            if (select.value !== button.dataset.value) {
                select.value = button.dataset.value;
                select.dispatchEvent(new Event('input', { bubbles: true }));
                select.dispatchEvent(new Event('change', { bubbles: true }));
            }
            popup.close();
        });

        popup.addEventListener('click', event => {
            if (event.target !== popup) return;
            const bounds = popup.getBoundingClientRect();
            if (event.clientX < bounds.left || event.clientX > bounds.right
                || event.clientY < bounds.top || event.clientY > bounds.bottom) popup.close();
        });
        popup.querySelector('[data-snowflake-choice-close]').addEventListener('click', () => popup.close());
        popup.addEventListener('close', () => {
            if (!activeField || popup.open) return;
            activeField.button.setAttribute('aria-expanded', 'false');
            if (!activeField.button.disabled) activeField.button.focus({ preventScroll: true });
            activeField = null;
            setActiveOption(null);
            groups = [];
            options.replaceChildren();
        });

        return { refresh, close: () => { if (popup.open) popup.close(); } };
    }

    globalThis.SnowflakeDropdowns = Object.freeze({ bind });
})();
