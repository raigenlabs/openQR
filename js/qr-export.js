(function (global) {
    'use strict';

    function buildFilename(data, format) {
        const ext = format === 'svg' ? 'svg' : 'png';
        const raw = String(data || '').trim();
        if (!raw) return `openqr-code.${ext}`;

        let slug = 'website';
        try {
            if (/^https?:\/\//i.test(raw)) {
                const url = new URL(raw);
                slug = url.hostname.replace(/^www\./, '');
            } else {
                slug = raw.slice(0, 24);
            }
        } catch (_) {
            slug = raw.slice(0, 24);
        }

        const safeSlug = slug
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '') || 'code';

        return `openqr-${safeSlug}.${ext}`;
    }

    async function exportQR(instance, data, format) {
        if (!instance || !data || !String(data).trim()) {
            throw new Error('Enter text or a URL to generate a QR code first.');
        }

        const ext = format === 'svg' ? 'svg' : 'png';
        const blob = await instance.getRawData(ext);

        if (!blob || blob.size === 0) {
            throw new Error(`Failed to generate ${ext.toUpperCase()} output.`);
        }

        const filename = buildFilename(data, ext);
        const objectUrl = URL.createObjectURL(blob);

        try {
            const link = document.createElement('a');
            link.href = objectUrl;
            link.download = filename;
            link.rel = 'noopener';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        } finally {
            setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        }

        return filename;
    }

    global.OpenQR = global.OpenQR || {};
    global.OpenQR.exporter = {
        buildFilename,
        exportQR
    };
})(window);
