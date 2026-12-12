(function (global) {
    'use strict';

    let deferredPrompt = null;

    function updateOnlineIndicator() {
        const badge = document.getElementById('netStatus');
        const label = document.getElementById('netStatusText');
        if (!badge || !label) return;

        const online = navigator.onLine !== false;
        badge.setAttribute('data-online', String(online));
        label.textContent = online ? 'Online' : 'Offline';
    }

    function initPWA(onNotify) {
        updateOnlineIndicator();
        global.addEventListener('online', () => {
            updateOnlineIndicator();
            if (typeof onNotify === 'function') onNotify('Back online');
        });
        global.addEventListener('offline', () => {
            updateOnlineIndicator();
            if (typeof onNotify === 'function') onNotify('Offline mode active — QR generation & image scan remain available');
        });

        const installBtn = document.getElementById('installAppBtn');

        global.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            deferredPrompt = e;
            if (installBtn) {
                installBtn.hidden = false;
            }
        });

        global.addEventListener('appinstalled', () => {
            deferredPrompt = null;
            if (installBtn) {
                installBtn.hidden = true;
            }
            if (typeof onNotify === 'function') onNotify('openQR installed');
        });

        if (installBtn) {
            installBtn.addEventListener('click', async () => {
                if (!deferredPrompt) return;
                deferredPrompt.prompt();
                try {
                    await deferredPrompt.userChoice;
                } finally {
                    deferredPrompt = null;
                    installBtn.hidden = true;
                }
            });
        }

        const isSecureOrigin = global.location.protocol === 'https:' ||
            global.location.hostname === 'localhost' ||
            global.location.hostname === '127.0.0.1';

        if ('serviceWorker' in navigator && isSecureOrigin) {
            global.addEventListener('load', () => {
                navigator.serviceWorker.register('./service-worker.js').catch(() => {
                    // Registration failed; app continues normally without offline cache
                });
            });
        }
    }

    global.OpenQR = global.OpenQR || {};
    global.OpenQR.pwa = {
        initPWA,
        updateOnlineIndicator
    };
})(window);
