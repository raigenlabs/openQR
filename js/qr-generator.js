(function (global) {
    'use strict';

    const GRADIENT_PRESETS = [
        { id: 'indigo-cyan', name: 'Indigo to Cyan', start: '#4F46E5', end: '#06B6D4', rotation: 45 },
        { id: 'purple-pink', name: 'Purple to Pink', start: '#7C3AED', end: '#EC4899', rotation: 45 },
        { id: 'blue-violet', name: 'Blue to Violet', start: '#2563EB', end: '#7C3AED', rotation: 135 },
        { id: 'emerald-cyan', name: 'Emerald to Cyan', start: '#059669', end: '#0891B2', rotation: 90 },
        { id: 'orange-pink', name: 'Orange to Pink', start: '#EA580C', end: '#DB2777', rotation: 45 }
    ];

    const SOLID_PRESETS = [
        '#1B1B1B',
        '#FFFFFF',
        '#334155',
        '#2563EB',
        '#059669',
        '#D97706',
        '#DC2626',
        '#7C3AED',
        '#DB2777'
    ];

    const BACKGROUND_PRESETS = [
        '#FFFFFF',
        '#F3F4F6',
        '#1F2937',
        '#000000',
        '#DBEAFE',
        '#DCFCE7',
        '#FEF3C7'
    ];

    const DOT_STYLES = [
        { value: 'rounded', label: 'Rounded' },
        { value: 'square', label: 'Square' },
        { value: 'dots', label: 'Dots' },
        { value: 'classy', label: 'Classy' },
        { value: 'classy-rounded', label: 'Classy+' },
        { value: 'extra-rounded', label: 'Extra' }
    ];

    function hexToRgb(hex) {
        const clean = String(hex || '').replace('#', '').trim();
        if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
        return {
            r: parseInt(clean.slice(0, 2), 16),
            g: parseInt(clean.slice(2, 4), 16),
            b: parseInt(clean.slice(4, 6), 16)
        };
    }

    function relativeLuminance(rgb) {
        const channel = (v) => {
            const s = v / 255;
            return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        };
        return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
    }

    function getContrastRatio(hexA, hexB) {
        const a = hexToRgb(hexA);
        const b = hexToRgb(hexB);
        if (!a || !b) return 21;
        const lumA = relativeLuminance(a);
        const lumB = relativeLuminance(b);
        const lighter = Math.max(lumA, lumB);
        const darker = Math.min(lumA, lumB);
        return (lighter + 0.05) / (darker + 0.05);
    }

    function checkContrast(state) {
        if (state.backgroundMode !== 'solid' || !state.backgroundColor) {
            return '';
        }

        const bg = state.backgroundColor;
        const minRatio = 3.0;
        if (state.colorMode === 'gradient') {
            const c1 = getContrastRatio(state.gradient.start, bg);
            const c2 = getContrastRatio(state.gradient.end, bg);
            if (c1 < minRatio || c2 < minRatio) {
                return 'Low contrast between gradient foreground and background colors may make scanning unreliable.';
            }
            return '';
        }
        const c = getContrastRatio(state.solidColor, bg);
        if (c < minRatio) {
            return 'Low contrast between foreground and background colors may make scanning unreliable.';
        }
        return '';
    }

    function buildQrOptions(state) {
        const isGradient = state.colorMode === 'gradient';
        const rad = ((Number(state.gradient && state.gradient.rotation) || 0) * Math.PI) / 180;
        const startColor = (state.gradient && state.gradient.start) || '#4F46E5';
        const endColor = (state.gradient && state.gradient.end) || '#06B6D4';
        const baseColor = isGradient ? startColor : (state.solidColor || '#1B1B1B');

        const dotsOptions = {
            type: state.dotStyle || 'rounded',
            color: baseColor
        };
        const cornersSquareOptions = {
            type: 'extra-rounded',
            color: baseColor
        };
        const cornersDotOptions = {
            type: 'dot',
            color: baseColor
        };

        if (isGradient) {
            const gradientConfig = {
                type: 'linear',
                rotation: rad,
                colorStops: [
                    { offset: 0, color: startColor },
                    { offset: 1, color: endColor }
                ]
            };
            dotsOptions.gradient = gradientConfig;
            cornersSquareOptions.gradient = gradientConfig;
            cornersDotOptions.gradient = gradientConfig;
        }

        const opts = {
            width: 280,
            height: 280,
            type: 'canvas',
            data: state.data,
            dotsOptions,
            cornersSquareOptions,
            cornersDotOptions,
            backgroundOptions: {
                round: 0,
                color: state.backgroundMode === 'solid' ? (state.backgroundColor || '#FFFFFF') : ''
            },
            qrOptions: {
                errorCorrectionLevel: state.logoSrc ? 'H' : 'M'
            },
            imageOptions: {
                hideBackgroundDots: true,
                crossOrigin: 'anonymous',
                margin: 6,
                imageSize: 0.28
            }
        };

        if (state.logoSrc) {
            opts.image = state.logoSrc;
        }

        return opts;
    }

    let instance = null;

    function render(state, mountEl, placeholderEl, stageEl) {
        if (!mountEl) return null;

        if (!state.data || !state.data.trim()) {
            mountEl.innerHTML = '';
            mountEl.hidden = true;
            if (placeholderEl) placeholderEl.hidden = true;
            instance = null;
            return null;
        }

        if (typeof global.QRCodeStyling !== 'function') {
            throw new Error('QRCodeStyling library is not loaded.');
        }

        if (placeholderEl) placeholderEl.hidden = true;
        mountEl.hidden = false;

        if (stageEl) {
            stageEl.classList.add('generating');
        }

        const opts = buildQrOptions(state);
        const isGradient = state.colorMode === 'gradient';

        if (!instance) {
            mountEl.innerHTML = '';
            instance = new global.QRCodeStyling(opts);
            instance.append(mountEl);
        } else {
            if (!isGradient && instance._options) {
                if (instance._options.dotsOptions) delete instance._options.dotsOptions.gradient;
                if (instance._options.cornersSquareOptions) delete instance._options.cornersSquareOptions.gradient;
                if (instance._options.cornersDotOptions) delete instance._options.cornersDotOptions.gradient;
            }
            if (!state.logoSrc && instance._options) {
                delete instance._options.image;
            }
            instance.update(opts);
        }

        if (stageEl) {
            setTimeout(() => stageEl.classList.remove('generating'), 220);
        }

        return instance;
    }

    function getInstance() {
        return instance;
    }

    global.OpenQR = global.OpenQR || {};
    global.OpenQR.generator = {
        GRADIENT_PRESETS,
        SOLID_PRESETS,
        BACKGROUND_PRESETS,
        DOT_STYLES,
        checkContrast,
        render,
        getInstance
    };
})(window);
