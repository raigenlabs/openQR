(function (global) {
    'use strict';

    const scanCanvas = document.createElement('canvas');
    const scanCtx = scanCanvas.getContext('2d', { willReadFrequently: true });

    let nativeDetector = null;
    let rafId = null;
    let boundVideoEl = null;
    let resultCallback = null;
    let errorCallback = null;
    let stateChangeCallback = null;

    const cameraState = {
        isActive: false,
        isScanning: false,
        isSwitching: false,
        activeStream: null,
        currentDeviceId: null,
        currentFacingMode: 'environment',
        availableCameras: []
    };

    function notifyStateChange() {
        if (typeof stateChangeCallback === 'function') {
            stateChangeCallback(getState());
        }
    }

    function getState() {
        return {
            isActive: cameraState.isActive,
            isScanning: cameraState.isScanning,
            isSwitching: cameraState.isSwitching,
            currentDeviceId: cameraState.currentDeviceId,
            currentFacingMode: cameraState.currentFacingMode,
            availableCameras: cameraState.availableCameras.slice()
        };
    }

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
        try {
            const parsed = new URL(text.trim());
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

    async function getAvailableCameras() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
            cameraState.availableCameras = [];
            return [];
        }
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            cameraState.availableCameras = devices.filter((d) => d.kind === 'videoinput');
        } catch (_) {
            cameraState.availableCameras = [];
        }
        return cameraState.availableCameras.slice();
    }

    function stopStreamTracks(stream) {
        if (!stream) return;
        stream.getTracks().forEach((track) => {
            try {
                track.stop();
            } catch (_) {
                // Ignore track stop errors
            }
        });
    }

    function stopScanLoop() {
        cameraState.isScanning = false;
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
    }

    function startScanLoop(videoEl) {
        stopScanLoop();
        if (!videoEl || !cameraState.activeStream) return;

        cameraState.isScanning = true;

        const tick = async () => {
            if (!cameraState.isScanning || !cameraState.activeStream || !videoEl) return;

            if (videoEl.readyState >= 2 && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
                scanCanvas.width = videoEl.videoWidth;
                scanCanvas.height = videoEl.videoHeight;
                scanCtx.drawImage(videoEl, 0, 0, scanCanvas.width, scanCanvas.height);

                try {
                    const decoded = await decodeCanvas(scanCanvas, scanCtx);
                    if (decoded && cameraState.isScanning) {
                        stopCamera();
                        if (typeof resultCallback === 'function') {
                            resultCallback(decoded);
                        }
                        return;
                    }
                } catch (_) {
                    // Continue scanning frames
                }
            }

            if (cameraState.isScanning) {
                rafId = requestAnimationFrame(tick);
            }
        };

        rafId = requestAnimationFrame(tick);
    }

    async function attachCameraStream(videoEl, stream) {
        if (!videoEl || !stream) {
            throw new Error('Video element or camera stream is unavailable.');
        }

        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack) {
            const settings = typeof videoTrack.getSettings === 'function' ? videoTrack.getSettings() : {};
            if (settings.deviceId) {
                cameraState.currentDeviceId = settings.deviceId;
            }
            if (settings.facingMode === 'user' || settings.facingMode === 'environment') {
                cameraState.currentFacingMode = settings.facingMode;
            }
            videoTrack.onended = () => {
                if (cameraState.activeStream === stream && !cameraState.isSwitching) {
                    cleanupCamera();
                    if (typeof errorCallback === 'function') {
                        errorCallback('Camera was disconnected.');
                    }
                }
            };
        }

        cameraState.activeStream = stream;
        cameraState.isActive = true;
        videoEl.srcObject = stream;
        await videoEl.play();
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
            return 'Requested camera is unavailable on this device.';
        }
        return (err && err.message) || 'Unable to access camera.';
    }

    function pickTargetCamera(cameras, targetFacingMode, currentDeviceId) {
        if (!Array.isArray(cameras) || cameras.length === 0) return null;

        const wantFront = targetFacingMode === 'user';
        const frontPattern = /front|user|facetime|selfie|integrated/i;
        const rearPattern = /back|rear|environment|wide/i;

        const labelMatch = cameras.find((cam) => {
            if (!cam.label || cam.deviceId === currentDeviceId) return false;
            return wantFront ? frontPattern.test(cam.label) : rearPattern.test(cam.label);
        });
        if (labelMatch) return labelMatch.deviceId;

        const other = cameras.find((cam) => cam.deviceId && cam.deviceId !== currentDeviceId);
        return other ? other.deviceId : null;
    }

    async function requestStream(constraints) {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            throw new Error('Camera access requires HTTPS or localhost in a supported browser.');
        }
        return navigator.mediaDevices.getUserMedia({ audio: false, video: constraints });
    }

    async function startCamera(options = {}) {
        const videoEl = options.videoEl || boundVideoEl;
        boundVideoEl = videoEl;
        if (typeof options.onResult === 'function') resultCallback = options.onResult;
        if (typeof options.onError === 'function') errorCallback = options.onError;
        if (typeof options.onStateChange === 'function') stateChangeCallback = options.onStateChange;

        if (!videoEl) {
            throw new Error('Scanner video element is missing.');
        }
        if (cameraState.isSwitching) {
            return cameraState.activeStream;
        }

        // Clean up any prior stream before starting
        stopScanLoop();
        if (cameraState.activeStream) {
            stopStreamTracks(cameraState.activeStream);
            cameraState.activeStream = null;
        }

        const requestedFacing = options.facingMode || cameraState.currentFacingMode || 'environment';
        const constraints = options.deviceId
            ? { deviceId: { exact: options.deviceId } }
            : { facingMode: { ideal: requestedFacing } };

        try {
            const stream = await requestStream(constraints);
            await attachCameraStream(videoEl, stream);
            await getAvailableCameras();
            startScanLoop(videoEl);
            notifyStateChange();
            return stream;
        } catch (err) {
            cleanupCamera();
            const msg = mapCameraError(err);
            if (typeof errorCallback === 'function') errorCallback(msg);
            throw new Error(msg);
        }
    }

    function stopCamera() {
        cleanupCamera();
    }

    function cleanupCamera() {
        stopScanLoop();
        if (cameraState.activeStream) {
            stopStreamTracks(cameraState.activeStream);
            cameraState.activeStream = null;
        }
        if (boundVideoEl) {
            boundVideoEl.pause();
            boundVideoEl.srcObject = null;
        }
        cameraState.isActive = false;
        cameraState.isSwitching = false;
        cameraState.currentDeviceId = null;
        notifyStateChange();
    }

    async function switchCamera() {
        if (!cameraState.isActive || cameraState.isSwitching || !boundVideoEl) {
            return null;
        }

        await getAvailableCameras();
        if (cameraState.availableCameras.length <= 1) {
            return null;
        }

        const prevDeviceId = cameraState.currentDeviceId;
        const prevFacingMode = cameraState.currentFacingMode;
        const nextFacingMode = prevFacingMode === 'environment' ? 'user' : 'environment';

        cameraState.isSwitching = true;
        notifyStateChange();

        // Stop scan loop and release old stream before opening new camera
        stopScanLoop();
        if (cameraState.activeStream) {
            stopStreamTracks(cameraState.activeStream);
            cameraState.activeStream = null;
        }
        boundVideoEl.srcObject = null;

        const targetDeviceId = pickTargetCamera(cameraState.availableCameras, nextFacingMode, prevDeviceId);
        const primaryConstraint = targetDeviceId
            ? { deviceId: { exact: targetDeviceId } }
            : { facingMode: { exact: nextFacingMode } };

        try {
            let stream;
            try {
                stream = await requestStream(primaryConstraint);
            } catch (_) {
                stream = await requestStream({ facingMode: { ideal: nextFacingMode } });
            }
            cameraState.currentFacingMode = nextFacingMode;
            await attachCameraStream(boundVideoEl, stream);
            await getAvailableCameras();
            startScanLoop(boundVideoEl);
            cameraState.isSwitching = false;
            notifyStateChange();
            return stream;
        } catch (err) {
            // Attempt to restore previous camera on switch failure
            try {
                const fallbackConstraint = prevDeviceId
                    ? { deviceId: { exact: prevDeviceId } }
                    : { facingMode: { ideal: prevFacingMode } };
                const restored = await requestStream(fallbackConstraint);
                cameraState.currentFacingMode = prevFacingMode;
                await attachCameraStream(boundVideoEl, restored);
                startScanLoop(boundVideoEl);
                cameraState.isSwitching = false;
                notifyStateChange();
            } catch (_) {
                cleanupCamera();
            }
            const msg = mapCameraError(err);
            if (typeof errorCallback === 'function') errorCallback(msg);
            throw new Error(msg);
        }
    }

    global.OpenQR = global.OpenQR || {};
    global.OpenQR.scanner = {
        isSafeHttpUrl,
        decodeImageFile,
        getAvailableCameras,
        attachCameraStream,
        startCamera,
        stopCamera,
        switchCamera,
        cleanupCamera,
        getState,
        isRunning: () => cameraState.isScanning
    };
})(window);
