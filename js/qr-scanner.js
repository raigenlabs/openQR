(function (global) {
    'use strict';

    let activeStream = null;
    let rafId = null;
    let isScanning = false;
    let nativeDetector = null;
    const scanCanvas = document.createElement('canvas');
    const scanCtx = scanCanvas.getContext('2d', { willReadFrequently: true });

    function initNativeDetector() {
        if (nativeDetector !== null) return nativeDetector;
        if ('BarcodeDetector' in global) {
            try {
                nativeDetector = new global.BarcodeDetector({ formats: ['qr_code'] });
                return nativeDetector;
            } catch (_) {
                nativeDetector = false;
                return false;
            }
        }
        nativeDetector = false;
        return false;
    }

    function isSafeHttpUrl(text) {
        if (!text || typeof text !== 'string') return false;
        const trimmed = text.trim();
        try {
            const parsed = new URL(trimmed);
            return parsed.protocol === 'http:' || parsed.protocol === 'https:';
        } catch (_) {
            return false;
        }
    }

    async function decodeCanvas(canvas, ctx) {
        const detector = initNativeDetector();
        if (detector) {
            try {
                const barcodes = await detector.detect(canvas);
                if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
                    return barcodes[0].rawValue;
                }
            } catch (_) {
                // Fall through to jsQR
            }
        }

        if (typeof global.jsQR === 'function') {
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const result = global.jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: 'attemptBoth'
            });
            if (result && result.data) {
                return result.data;
            }
        }

        return null;
    }

    async function decodeImageFile(file) {
        const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
        if (!file || (file.type && !allowedTypes.includes(file.type.toLowerCase()))) {
            throw new Error('Unsupported image format. Please choose a PNG, JPG, JPEG, or WEBP image.');
        }

        const objectUrl = URL.createObjectURL(file);
        try {
            const img = await new Promise((resolve, reject) => {
                const el = new Image();
                el.onload = () => resolve(el);
                el.onerror = () => reject(new Error('Could not load the selected image.'));
                el.src = objectUrl;
            });

            const maxDim = 1400;
            let w = img.naturalWidth || img.width;
            let h = img.naturalHeight || img.height;
            if (!w || !h) {
                throw new Error('The selected image has invalid dimensions.');
            }
            if (w > maxDim || h > maxDim) {
                const scale = Math.min(maxDim / w, maxDim / h);
                w = Math.round(w * scale);
                h = Math.round(h * scale);
            }

            scanCanvas.width = w;
            scanCanvas.height = h;
            scanCtx.clearRect(0, 0, w, h);
            scanCtx.drawImage(img, 0, 0, w, h);

            const decoded = await decodeCanvas(scanCanvas, scanCtx);
            if (!decoded) {
                throw new Error('No QR code was detected in this image.');
            }
            return decoded;
        } finally {
            URL.revokeObjectURL(objectUrl);
        }
    }

    async function listCameras() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
            return [];
        }
        const devices = await navigator.mediaDevices.enumerateDevices();
        return devices.filter((d) => d.kind === 'videoinput');
    }

    function stopCamera(videoEl) {
        isScanning = false;
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        if (activeStream) {
            activeStream.getTracks().forEach((track) => {
                try {
                    track.stop();
                } catch (_) {
                    // Ignore stop errors
                }
            });
            activeStream = null;
        }
        if (videoEl) {
            videoEl.pause();
            videoEl.srcObject = null;
        }
    }

    function mapCameraError(err) {
        const name = err && err.name ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
            return 'Camera permission was denied. Allow camera access in your browser settings or upload an image instead.';
        }
        if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
            return 'No camera was found on this device. You can still scan QR codes by uploading an image.';
        }
        if (name === 'NotReadableError' || name === 'TrackStartError') {
            return 'Camera is currently in use by another application.';
        }
        if (name === 'OverconstrainedError') {
            return 'Selected camera is unavailable. Try another camera.';
        }
        return (err && err.message) || 'Unable to access camera.';
    }

    async function startCamera(videoEl, deviceId, onResult, onError) {
        stopCamera(videoEl);

        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            throw new Error('Camera access requires HTTPS or localhost in a supported browser.');
        }

        const constraints = {
            audio: false,
            video: deviceId
                ? { deviceId: { exact: deviceId } }
                : { facingMode: { ideal: 'environment' } }
        };

        try {
            activeStream = await navigator.mediaDevices.getUserMedia(constraints);
            videoEl.srcObject = activeStream;
            await videoEl.play();
            isScanning = true;

            const tick = async () => {
                if (!isScanning || !activeStream) return;
                if (videoEl.readyState >= 2 && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
                    scanCanvas.width = videoEl.videoWidth;
                    scanCanvas.height = videoEl.videoHeight;
                    scanCtx.drawImage(videoEl, 0, 0, scanCanvas.width, scanCanvas.height);
                    try {
                        const decoded = await decodeCanvas(scanCanvas, scanCtx);
                        if (decoded && isScanning) {
                            stopCamera(videoEl);
                            if (typeof onResult === 'function') onResult(decoded);
                            return;
                        }
                    } catch (_) {
                        // Continue scanning frames
                    }
                }
                if (isScanning) {
                    rafId = requestAnimationFrame(tick);
                }
            };

            rafId = requestAnimationFrame(tick);
            return activeStream;
        } catch (err) {
            stopCamera(videoEl);
            const msg = mapCameraError(err);
            if (typeof onError === 'function') onError(msg);
            throw new Error(msg);
        }
    }

    global.OpenQR = global.OpenQR || {};
    global.OpenQR.scanner = {
        isSafeHttpUrl,
        decodeImageFile,
        listCameras,
        startCamera,
        stopCamera,
        isRunning: () => isScanning
    };
})(window);
