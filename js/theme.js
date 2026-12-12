(function (global) {
    'use strict';

    const STORAGE_KEY = 'openqr-theme';

    function getSystemTheme() {
        if (global.matchMedia && global.matchMedia('(prefers-color-scheme: dark)').matches) {
            return 'dark';
        }
        return 'light';
    }

    function getSavedTheme() {
        try {
            const saved = global.localStorage.getItem(STORAGE_KEY);
            if (saved === 'light' || saved === 'dark') {
                return saved;
            }
        } catch (_) {
            // Ignore storage access errors in restricted contexts
        }
        return null;
    }

    function getInitialTheme() {
        return getSavedTheme() || getSystemTheme();
    }

    function applyTheme(theme, persist) {
        const resolved = theme === 'dark' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', resolved);

        const metaTheme = document.querySelector('meta[name="theme-color"]');
        if (metaTheme) {
            metaTheme.setAttribute('content', resolved === 'dark' ? '#181817' : '#EEEEEC');
        }

        if (persist) {
            try {
                global.localStorage.setItem(STORAGE_KEY, resolved);
            } catch (_) {
                // Ignore storage errors
            }
        }

        updateToggleUI(resolved);
        return resolved;
    }

    function updateToggleUI(theme) {
        const btn = document.getElementById('themeToggleBtn');
        if (!btn) return;

        const isDark = theme === 'dark';
        btn.setAttribute('aria-pressed', String(isDark));
        btn.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
        btn.setAttribute('title', isDark ? 'Switch to light theme' : 'Switch to dark theme');

        const sunIcon = btn.querySelector('[data-theme-icon="sun"]');
        const moonIcon = btn.querySelector('[data-theme-icon="moon"]');
        if (sunIcon && moonIcon) {
            sunIcon.style.display = isDark ? 'inline-flex' : 'none';
            moonIcon.style.display = isDark ? 'none' : 'inline-flex';
        }
    }

    function initTheme(onThemeChange) {
        const current = document.documentElement.getAttribute('data-theme') || getInitialTheme();
        applyTheme(current, false);

        const btn = document.getElementById('themeToggleBtn');
        if (btn) {
            btn.addEventListener('click', () => {
                const active = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
                const next = active === 'dark' ? 'light' : 'dark';
                applyTheme(next, true);
                if (typeof onThemeChange === 'function') {
                    onThemeChange(next);
                }
            });
        }

        if (global.matchMedia) {
            const mq = global.matchMedia('(prefers-color-scheme: dark)');
            const handler = (e) => {
                if (!getSavedTheme()) {
                    const next = e.matches ? 'dark' : 'light';
                    applyTheme(next, false);
                    if (typeof onThemeChange === 'function') {
                        onThemeChange(next);
                    }
                }
            };
            if (typeof mq.addEventListener === 'function') {
                mq.addEventListener('change', handler);
            } else if (typeof mq.addListener === 'function') {
                mq.addListener(handler);
            }
        }
    }

    global.OpenQR = global.OpenQR || {};
    global.OpenQR.theme = {
        getInitialTheme,
        applyTheme,
        initTheme
    };
})(window);
