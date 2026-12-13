(function (global) {
    'use strict';

    const MAX_INCOMING_LENGTH = 2048;
    const LONG_URL_WARN_LENGTH = 1500;
    const VALID_DOTS = new Set(['rounded', 'square', 'dots', 'classy', 'classy-rounded', 'extra-rounded']);

    function isValidHex(val) {
        return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim());
    }

    function buildShareUrl(state) {
        const data = String(state.data || '').trim();
        if (!data) {
            throw new Error('Enter text or a URL before sharing.');
        }

        const base = new URL(global.location.href);
        base.search = '';
        base.hash = '';

        const params = new URLSearchParams();
        params.set('data', data);

        if (VALID_DOTS.has(state.dotStyle)) {
            params.set('dot', state.dotStyle);
        }

        if (state.colorMode === 'gradient') {
            params.set('mode', 'gradient');
            if (isValidHex(state.gradient.start)) params.set('g1', state.gradient.start);
            if (isValidHex(state.gradient.end)) params.set('g2', state.gradient.end);
            params.set('rot', String(Number(state.gradient.rotation) || 0));
        } else if (isValidHex(state.solidColor)) {
            params.set('color', state.solidColor);
        }

        if (state.backgroundMode === 'solid' && isValidHex(state.backgroundColor)) {
            params.set('bg', state.backgroundColor);
        }

        base.search = params.toString();
        const urlString = base.toString();

        return {
            url: urlString,
            isLong: urlString.length > LONG_URL_WARN_LENGTH
        };
    }

    function parseIncomingUrl() {
        try {
            const params = new URLSearchParams(global.location.search);
            const rawData = params.get('data');
            if (!rawData || !rawData.trim()) {
                return null;
            }

            let data = rawData.trim();
            let truncated = false;
            if (data.length > MAX_INCOMING_LENGTH) {
                data = data.slice(0, MAX_INCOMING_LENGTH);
                truncated = true;
            }

            const result = {
                data,
                truncated,
                hasSharedParams: true
            };

            const dot = params.get('dot');
            if (dot && VALID_DOTS.has(dot)) {
                result.dotStyle = dot;
            }

            const mode = params.get('mode');
            if (mode === 'gradient') {
                const g1 = params.get('g1');
                const g2 = params.get('g2');
                const rot = Number(params.get('rot'));
                if (isValidHex(g1) && isValidHex(g2)) {
                    result.colorMode = 'gradient';
                    result.gradient = {
                        start: g1,
                        end: g2,
                        rotation: Number.isFinite(rot) ? ((rot % 360) + 360) % 360 : 45
                    };
                }
            } else {
                const color = params.get('color');
                if (isValidHex(color)) {
                    result.colorMode = 'solid';
                    result.solidColor = color;
                }
            }

            const bg = params.get('bg');
            if (bg === 'transparent') {
                result.backgroundMode = 'transparent';
            } else if (isValidHex(bg)) {
                result.backgroundMode = 'solid';
                result.backgroundColor = bg;
            }

            return result;
        } catch (_) {
            return { error: 'Invalid share link parameters were ignored.' };
        }
    }

    function clearSharedParams() {
        try {
            const cleanUrl = new URL(global.location.href);
            cleanUrl.search = '';
            global.history.replaceState({}, document.title, cleanUrl.pathname + cleanUrl.hash);
        } catch (_) {
            // Ignore history errors
        }
    }

    async function copyText(text) {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(text);
            return;
        }

        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(textarea);
        if (!ok) {
            throw new Error('Clipboard copy failed.');
        }
    }

    global.OpenQR = global.OpenQR || {};
    global.OpenQR.share = {
        buildShareUrl,
        parseIncomingUrl,
        clearSharedParams,
        copyText
    };
})(window);
