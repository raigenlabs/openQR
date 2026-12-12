(function (global) {
    'use strict';

    const OpenQR = global.OpenQR || {};

    const state = {
        mode: 'generate',
        data: '',
        dotStyle: 'rounded',
        colorMode: 'solid',
        solidColor: '#1B1B1B',
        gradient: {
            start: '#4F46E5',
            end: '#06B6D4',
            rotation: 45
        },
        logoSrc: null,
        exportFormat: 'png'
    };

    const MAX_LOGO_BYTES = 5 * 1024 * 1024;
    let inputDebounceTimer = null;

    function showToast(message) {
        const region = document.getElementById('toastRegion');
        if (!region || !message) return;

        const toast = document.createElement('div');
        toast.className = 'toast';
        toast.setAttribute('role', 'status');
        toast.textContent = message;
        region.appendChild(toast);

        setTimeout(() => {
            if (toast.parentNode === region) {
                region.removeChild(toast);
            }
        }, 3200);
    }

    function updateContrastBanner() {
        const banner = document.getElementById('contrastWarning');
        const msgEl = document.getElementById('contrastWarningText');
        if (!banner || !msgEl) return;

        if (!state.data.trim()) {
            banner.hidden = true;
            return;
        }

        const msg = OpenQR.generator.checkContrast(state);
        if (msg) {
            msgEl.textContent = msg;
            banner.hidden = false;
        } else {
            banner.hidden = true;
        }
    }

    function updateActionButtons() {
        const hasData = Boolean(state.data.trim());
        const downloadMainBtn = document.getElementById('downloadMainBtn');
        const downloadPngBtn = document.getElementById('downloadPngBtn');
        const downloadSvgBtn = document.getElementById('downloadSvgBtn');
        const shareBtn = document.getElementById('shareBtn');

        if (downloadMainBtn) {
            downloadMainBtn.disabled = !hasData;
            downloadMainBtn.textContent = `Download ${state.exportFormat.toUpperCase()}`;
        }
        if (downloadPngBtn) downloadPngBtn.disabled = !hasData;
        if (downloadSvgBtn) downloadSvgBtn.disabled = !hasData;
        if (shareBtn) shareBtn.disabled = !hasData;
    }

    function openResultSection() {
        const section = document.getElementById('qrResultSection');
        if (!section) return;
        if (section.hidden) {
            section.hidden = false;
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    section.classList.add('is-visible');
                });
            });
        }
    }

    function closeResultSection() {
        const section = document.getElementById('qrResultSection');
        if (!section) return;
        section.classList.remove('is-visible');
        section.hidden = true;
    }

    function renderQRCode() {
        const mountEl = document.getElementById('qrCodeEl');
        const placeholderEl = document.getElementById('qrPlaceholder');
        const stageEl = document.getElementById('qrStage');

        if (!state.data || !state.data.trim()) {
            closeResultSection();
            OpenQR.generator.render(state, mountEl, placeholderEl, stageEl);
            updateContrastBanner();
            updateActionButtons();
            return;
        }

        openResultSection();

        try {
            OpenQR.generator.render(state, mountEl, placeholderEl, stageEl);
        } catch (err) {
            showToast(err.message || 'Unable to render QR code.');
        }
        updateContrastBanner();
        updateActionButtons();
    }

    function syncControlsUI() {
        const solidTab = document.getElementById('modeSolidBtn');
        const gradTab = document.getElementById('modeGradientBtn');
        const solidPanel = document.getElementById('solidPanel');
        const gradPanel = document.getElementById('gradientPanel');

        const isGradient = state.colorMode === 'gradient';
        if (solidTab) solidTab.setAttribute('aria-pressed', String(!isGradient));
        if (gradTab) gradTab.setAttribute('aria-pressed', String(isGradient));
        if (solidPanel) solidPanel.hidden = isGradient;
        if (gradPanel) gradPanel.hidden = !isGradient;

        const customSolid = document.getElementById('customColorPicker');
        if (customSolid) customSolid.value = state.solidColor;
        document.querySelectorAll('.swatch').forEach((sw) => {
            sw.classList.toggle('sel', sw.dataset.color.toLowerCase() === state.solidColor.toLowerCase());
        });

        const gradStart = document.getElementById('gradStartPicker');
        const gradEnd = document.getElementById('gradEndPicker');
        if (gradStart) gradStart.value = state.gradient.start;
        if (gradEnd) gradEnd.value = state.gradient.end;

        document.querySelectorAll('.grad-preset-btn').forEach((btn) => {
            const match = btn.dataset.start.toLowerCase() === state.gradient.start.toLowerCase() &&
                btn.dataset.end.toLowerCase() === state.gradient.end.toLowerCase();
            btn.classList.toggle('sel', match);
        });

        document.querySelectorAll('.rot-btn').forEach((btn) => {
            btn.classList.toggle('sel', Number(btn.dataset.rot) === Number(state.gradient.rotation));
        });

        document.querySelectorAll('.dot-opt').forEach((opt) => {
            opt.classList.toggle('sel', opt.dataset.style === state.dotStyle);
        });

        document.querySelectorAll('.format-btn').forEach((btn) => {
            btn.setAttribute('aria-pressed', String(btn.dataset.format === state.exportFormat));
        });

        updateActionButtons();
    }

    function switchMode(nextMode) {
        state.mode = nextMode === 'scan' ? 'scan' : 'generate';

        const genTab = document.getElementById('tabGenerate');
        const scanTab = document.getElementById('tabScan');
        const genPanel = document.getElementById('generatePanel');
        const scanPanel = document.getElementById('scanPanel');

        if (genTab) genTab.setAttribute('aria-selected', String(state.mode === 'generate'));
        if (scanTab) scanTab.setAttribute('aria-selected', String(state.mode === 'scan'));
        if (genPanel) genPanel.hidden = state.mode !== 'generate';
        if (scanPanel) scanPanel.hidden = state.mode !== 'scan';

        if (state.mode !== 'scan') {
            stopScannerCamera();
        }
    }

    function stopScannerCamera() {
        const videoEl = document.getElementById('scannerVideo');
        const stageEl = document.getElementById('scannerStage');
        const startBtn = document.getElementById('startCameraBtn');
        const stopBtn = document.getElementById('stopCameraBtn');

        OpenQR.scanner.stopCamera(videoEl);
        if (stageEl) stageEl.classList.remove('active');
        if (startBtn) startBtn.hidden = false;
        if (stopBtn) stopBtn.hidden = true;
    }

    function showScanResult(text) {
        const resultBox = document.getElementById('scanResultBox');
        const resultText = document.getElementById('scanResultText');
        const openLinkBtn = document.getElementById('openScanLinkBtn');
        const errorBox = document.getElementById('scanErrorBox');

        if (errorBox) errorBox.hidden = true;
        if (!resultBox || !resultText) return;

        resultText.textContent = text;
        resultBox.hidden = false;

        if (openLinkBtn) {
            if (OpenQR.scanner.isSafeHttpUrl(text)) {
                openLinkBtn.href = text.trim();
                openLinkBtn.hidden = false;
            } else {
                openLinkBtn.removeAttribute('href');
                openLinkBtn.hidden = true;
            }
        }
    }

    function showScanError(message) {
        const errorBox = document.getElementById('scanErrorBox');
        if (!errorBox) return;
        errorBox.textContent = message;
        errorBox.hidden = false;
    }

    async function populateCameraList() {
        const select = document.getElementById('cameraSelect');
        if (!select) return;

        try {
            const cameras = await OpenQR.scanner.listCameras();
            select.innerHTML = '';
            if (cameras.length <= 1) {
                select.hidden = true;
                return;
            }
            cameras.forEach((cam, idx) => {
                const opt = document.createElement('option');
                opt.value = cam.deviceId;
                opt.textContent = cam.label || `Camera ${idx + 1}`;
                select.appendChild(opt);
            });
            select.hidden = false;
        } catch (_) {
            select.hidden = true;
        }
    }

    async function startScannerCamera(deviceId) {
        const videoEl = document.getElementById('scannerVideo');
        const stageEl = document.getElementById('scannerStage');
        const startBtn = document.getElementById('startCameraBtn');
        const stopBtn = document.getElementById('stopCameraBtn');
        const errorBox = document.getElementById('scanErrorBox');

        if (errorBox) errorBox.hidden = true;

        try {
            await OpenQR.scanner.startCamera(
                videoEl,
                deviceId,
                (decoded) => {
                    stopScannerCamera();
                    showScanResult(decoded);
                    showToast('QR code decoded');
                },
                (errMsg) => {
                    stopScannerCamera();
                    showScanError(errMsg);
                }
            );
            if (stageEl) stageEl.classList.add('active');
            if (startBtn) startBtn.hidden = true;
            if (stopBtn) stopBtn.hidden = false;
            await populateCameraList();
        } catch (err) {
            stopScannerCamera();
            showScanError(err.message || 'Unable to start camera.');
        }
    }

    async function handleExport(format) {
        const instance = OpenQR.generator.getInstance();
        try {
            const filename = await OpenQR.exporter.exportQR(instance, state.data, format);
            showToast(`Downloaded ${filename}`);
        } catch (err) {
            showToast(err.message || 'Export failed.');
        }
    }

    function initGeneratorEvents() {
        const inputEl = document.getElementById('qrDataInput');
        const goBtn = document.getElementById('qrGenerateBtn');

        const commitInput = () => {
            if (!inputEl) return;
            state.data = inputEl.value.trim();
            renderQRCode();
        };

        if (inputEl) {
            inputEl.addEventListener('input', () => {
                clearTimeout(inputDebounceTimer);
                inputDebounceTimer = setTimeout(commitInput, 180);
            });
            inputEl.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    clearTimeout(inputDebounceTimer);
                    commitInput();
                }
            });
        }

        if (goBtn) {
            goBtn.addEventListener('click', () => {
                clearTimeout(inputDebounceTimer);
                commitInput();
                if (!state.data && inputEl) inputEl.focus();
            });
        }

        const solidTab = document.getElementById('modeSolidBtn');
        const gradTab = document.getElementById('modeGradientBtn');
        if (solidTab) {
            solidTab.addEventListener('click', () => {
                state.colorMode = 'solid';
                syncControlsUI();
                renderQRCode();
            });
        }
        if (gradTab) {
            gradTab.addEventListener('click', () => {
                state.colorMode = 'gradient';
                syncControlsUI();
                renderQRCode();
            });
        }

        document.querySelectorAll('.swatch').forEach((sw) => {
            sw.addEventListener('click', () => {
                state.colorMode = 'solid';
                state.solidColor = sw.dataset.color;
                syncControlsUI();
                renderQRCode();
            });
        });

        const customSolid = document.getElementById('customColorPicker');
        if (customSolid) {
            customSolid.addEventListener('input', (e) => {
                state.colorMode = 'solid';
                state.solidColor = e.target.value;
                syncControlsUI();
                renderQRCode();
            });
        }

        document.querySelectorAll('.grad-preset-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                state.colorMode = 'gradient';
                state.gradient.start = btn.dataset.start;
                state.gradient.end = btn.dataset.end;
                state.gradient.rotation = Number(btn.dataset.rot) || 45;
                syncControlsUI();
                renderQRCode();
            });
        });

        const gradStart = document.getElementById('gradStartPicker');
        const gradEnd = document.getElementById('gradEndPicker');
        if (gradStart) {
            gradStart.addEventListener('input', (e) => {
                state.colorMode = 'gradient';
                state.gradient.start = e.target.value;
                syncControlsUI();
                renderQRCode();
            });
        }
        if (gradEnd) {
            gradEnd.addEventListener('input', (e) => {
                state.colorMode = 'gradient';
                state.gradient.end = e.target.value;
                syncControlsUI();
                renderQRCode();
            });
        }

        document.querySelectorAll('.rot-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                state.colorMode = 'gradient';
                state.gradient.rotation = Number(btn.dataset.rot) || 0;
                syncControlsUI();
                renderQRCode();
            });
        });

        document.querySelectorAll('.dot-opt').forEach((opt) => {
            opt.addEventListener('click', () => {
                state.dotStyle = opt.dataset.style;
                syncControlsUI();
                renderQRCode();
            });
        });

        const logoInput = document.getElementById('logoFileInput');
        const logoWrap = document.getElementById('logoThumbWrap');
        const logoPreview = document.getElementById('logoPreview');
        const clearLogoBtn = document.getElementById('clearLogoBtn');

        if (logoInput) {
            logoInput.addEventListener('change', (e) => {
                const file = e.target.files && e.target.files[0];
                if (!file) return;
                if (!file.type || !file.type.startsWith('image/')) {
                    showToast('Please select a valid image file for the logo.');
                    logoInput.value = '';
                    return;
                }
                if (file.size > MAX_LOGO_BYTES) {
                    showToast('Logo image must be under 5 MB.');
                    logoInput.value = '';
                    return;
                }

                const reader = new FileReader();
                reader.onload = (ev) => {
                    state.logoSrc = ev.target.result;
                    if (logoPreview) logoPreview.src = state.logoSrc;
                    if (logoWrap) logoWrap.hidden = false;
                    renderQRCode();
                    showToast('Logo embedded');
                };
                reader.onerror = () => {
                    showToast('Could not read the logo image.');
                };
                reader.readAsDataURL(file);
            });
        }

        if (clearLogoBtn) {
            clearLogoBtn.addEventListener('click', () => {
                state.logoSrc = null;
                if (logoInput) logoInput.value = '';
                if (logoPreview) logoPreview.removeAttribute('src');
                if (logoWrap) logoWrap.hidden = true;
                renderQRCode();
                showToast('Logo removed');
            });
        }

        document.querySelectorAll('.format-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
                state.exportFormat = btn.dataset.format === 'svg' ? 'svg' : 'png';
                syncControlsUI();
            });
        });

        const downloadMainBtn = document.getElementById('downloadMainBtn');
        const downloadPngBtn = document.getElementById('downloadPngBtn');
        const downloadSvgBtn = document.getElementById('downloadSvgBtn');

        if (downloadMainBtn) {
            downloadMainBtn.addEventListener('click', () => handleExport(state.exportFormat));
        }
        if (downloadPngBtn) {
            downloadPngBtn.addEventListener('click', () => handleExport('png'));
        }
        if (downloadSvgBtn) {
            downloadSvgBtn.addEventListener('click', () => handleExport('svg'));
        }

        const shareBtn = document.getElementById('shareBtn');
        if (shareBtn) {
            shareBtn.addEventListener('click', async () => {
                try {
                    const { url, isLong } = OpenQR.share.buildShareUrl(state);
                    await OpenQR.share.copyText(url);
                    showToast(
                        isLong
                            ? 'Share URL copied (note: very long URLs may be truncated by some apps)'
                            : 'Share URL copied to clipboard'
                    );
                } catch (err) {
                    showToast(err.message || 'Could not copy share URL.');
                }
            });
        }

        const clearSharedBtn = document.getElementById('clearSharedBtn');
        const sharedBanner = document.getElementById('sharedBanner');
        if (clearSharedBtn) {
            clearSharedBtn.addEventListener('click', () => {
                OpenQR.share.clearSharedParams();
                if (sharedBanner) sharedBanner.hidden = true;
                showToast('Cleared shared data from address bar');
            });
        }
    }

    function initScannerEvents() {
        const startBtn = document.getElementById('startCameraBtn');
        const stopBtn = document.getElementById('stopCameraBtn');
        const cameraSelect = document.getElementById('cameraSelect');
        const imageInput = document.getElementById('scanImageInput');
        const dropzone = document.getElementById('scanDropzone');
        const copyBtn = document.getElementById('copyScanBtn');

        if (startBtn) {
            startBtn.addEventListener('click', () => {
                const chosen = cameraSelect && !cameraSelect.hidden ? cameraSelect.value : undefined;
                startScannerCamera(chosen);
            });
        }
        if (stopBtn) {
            stopBtn.addEventListener('click', stopScannerCamera);
        }
        if (cameraSelect) {
            cameraSelect.addEventListener('change', () => {
                if (OpenQR.scanner.isRunning()) {
                    startScannerCamera(cameraSelect.value);
                }
            });
        }

        const processImageFile = async (file) => {
            if (!file) return;
            const errorBox = document.getElementById('scanErrorBox');
            if (errorBox) errorBox.hidden = true;

            try {
                const decoded = await OpenQR.scanner.decodeImageFile(file);
                showScanResult(decoded);
                showToast('QR code decoded from image');
            } catch (err) {
                showScanError(err.message || 'Could not decode QR code from image.');
            }
        };

        if (imageInput) {
            imageInput.addEventListener('change', (e) => {
                const file = e.target.files && e.target.files[0];
                processImageFile(file);
                imageInput.value = '';
            });
        }

        if (dropzone) {
            dropzone.addEventListener('dragover', (e) => {
                e.preventDefault();
                dropzone.classList.add('dragover');
            });
            dropzone.addEventListener('dragleave', () => {
                dropzone.classList.remove('dragover');
            });
            dropzone.addEventListener('drop', (e) => {
                e.preventDefault();
                dropzone.classList.remove('dragover');
                const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
                processImageFile(file);
            });
        }

        if (copyBtn) {
            copyBtn.addEventListener('click', async () => {
                const resultText = document.getElementById('scanResultText');
                const val = resultText ? resultText.textContent : '';
                if (!val) return;
                try {
                    await OpenQR.share.copyText(val);
                    showToast('Scanned text copied');
                } catch (_) {
                    showToast('Could not copy to clipboard');
                }
            });
        }

        global.addEventListener('pagehide', stopScannerCamera);
    }

    function restoreFromQuery() {
        const incoming = OpenQR.share.parseIncomingUrl();
        if (!incoming) return;

        if (incoming.error) {
            showToast(incoming.error);
            return;
        }

        state.data = incoming.data;
        if (incoming.dotStyle) state.dotStyle = incoming.dotStyle;
        if (incoming.colorMode) state.colorMode = incoming.colorMode;
        if (incoming.solidColor) state.solidColor = incoming.solidColor;
        if (incoming.gradient) state.gradient = incoming.gradient;

        const inputEl = document.getElementById('qrDataInput');
        if (inputEl) inputEl.value = state.data;

        const sharedBanner = document.getElementById('sharedBanner');
        if (sharedBanner) sharedBanner.hidden = false;

        if (incoming.truncated) {
            showToast('Shared QR data was truncated to 2048 characters.');
        }

        syncControlsUI();
        renderQRCode();
    }

    function fetchGitHubStars() {
        if (navigator.onLine === false) return;
        fetch('https://api.github.com/repos/raigenlabs/openQR')
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (!data || typeof data.stargazers_count !== 'number') return;
                const el = document.getElementById('starCount');
                if (!el) return;
                el.textContent = data.stargazers_count >= 1000
                    ? `${(data.stargazers_count / 1000).toFixed(1)}k`
                    : String(data.stargazers_count);
            })
            .catch(() => {
                // Keep default 0 when offline or rate-limited
            });
    }

    function init() {
        if (global.lucide && typeof global.lucide.createIcons === 'function') {
            global.lucide.createIcons();
        }

        if (OpenQR.theme) {
            OpenQR.theme.initTheme();
        }

        if (OpenQR.pwa) {
            OpenQR.pwa.initPWA(showToast);
        }

        const tabGenerate = document.getElementById('tabGenerate');
        const tabScan = document.getElementById('tabScan');
        if (tabGenerate) tabGenerate.addEventListener('click', () => switchMode('generate'));
        if (tabScan) tabScan.addEventListener('click', () => switchMode('scan'));

        initGeneratorEvents();
        initScannerEvents();
        syncControlsUI();
        restoreFromQuery();
        fetchGitHubStars();
    }

    document.addEventListener('DOMContentLoaded', init);
})(window);
