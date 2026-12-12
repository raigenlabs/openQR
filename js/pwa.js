(function (global) {
    'use strict';

    let deferredPrompt = null;

    const INSTALL_STORAGE_KEY = 'openqr-installed';

    function isAppInstalled() {
        if (global.matchMedia && global.matchMedia('(display-mode: standalone)').matches) {
            return true;
        }
        if (global.navigator && global.navigator.standalone === true) {
            return true;
        }
        try {
            return global.localStorage.getItem(INSTALL_STORAGE_KEY) === 'true';
        } catch (_) {
            return false;
        }
    }

    function markInstalled(installBtn, coffeeBtn) {
        try {
            global.localStorage.setItem(INSTALL_STORAGE_KEY, 'true');
        } catch (_) {}
        if (installBtn) installBtn.hidden = true;
        if (coffeeBtn) coffeeBtn.hidden = false;
    }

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
        const coffeeBtn = document.getElementById('buyCoffeeBtn');

        if (isAppInstalled()) {
            if (installBtn) installBtn.hidden = true;
            if (coffeeBtn) coffeeBtn.hidden = false;
        } else {
            if (installBtn) installBtn.hidden = true;
            if (coffeeBtn) coffeeBtn.hidden = false;
        }

        global.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            deferredPrompt = e;
            if (!isAppInstalled() && installBtn) {
                installBtn.hidden = false;
                if (coffeeBtn) coffeeBtn.hidden = true;
            }
        });

        global.addEventListener('appinstalled', () => {
            deferredPrompt = null;
            markInstalled(installBtn, coffeeBtn);
            if (typeof onNotify === 'function') onNotify('openQR installed');
        });

        if (installBtn) {
            installBtn.addEventListener('click', async () => {
                if (!deferredPrompt) return;
                deferredPrompt.prompt();
                try {
                    const choice = await deferredPrompt.userChoice;
                    if (choice && choice.outcome === 'accepted') {
                        markInstalled(installBtn, coffeeBtn);
                    } else {
                        installBtn.hidden = true;
                        if (coffeeBtn) coffeeBtn.hidden = false;
                    }
                } finally {
                    deferredPrompt = null;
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
