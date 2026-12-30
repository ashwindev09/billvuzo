import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, ScanLine, SwitchCamera, X } from 'lucide-react';
import { BrowserMultiFormatReader, NotFoundException } from '@zxing/library';
import { normalizeScannedCode } from '../lib/barcode';

function stopVideoElementTracks(videoEl: HTMLVideoElement | null) {
  if (!videoEl) return;
  const stream = videoEl.srcObject;
  if (stream && typeof (stream as MediaStream).getTracks === 'function') {
    (stream as MediaStream).getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // Ignore already-stopped track errors
      }
    });
  }
  try {
    videoEl.srcObject = null;
  } catch {
    // Ignore read-only property errors in older browsers
  }
}

function mapCameraError(err: unknown): string {
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Camera access was denied. Allow camera permission in your browser settings or type the barcode below.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No camera was found on this device. You can type or paste the barcode below.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Your camera is currently used by another app. Close the other app or enter the barcode manually.';
  }
  if (name === 'OverconstrainedError') {
    return 'Rear camera could not start with default settings. Try switching cameras or typing the barcode.';
  }
  if (msg.toLowerCase().includes('secure') || (typeof window !== 'undefined' && !window.isSecureContext)) {
    return 'Live camera scanning requires HTTPS. Enter or scan the barcode manually below.';
  }
  return 'Could not start live camera preview. Enter or scan the barcode below.';
}

export function CameraBarcodeScannerModal({
  open,
  title = 'Scan Barcode',
  subtitle = 'Point your phone camera at a product barcode.',
  onDetected,
  onClose,
}: {
  open: boolean;
  title?: string;
  subtitle?: string;
  onDetected: (code: string) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);
  const hasDetectedRef = useRef(false);

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [retryNonce, setRetryNonce] = useState(0);

  const cleanupScanner = useCallback(() => {
    const reader = readerRef.current;
    readerRef.current = null;
    if (reader) {
      try {
        reader.reset();
      } catch {
        // Ignore cleanup errors when scanner was not actively streaming
      }
    }
    stopVideoElementTracks(videoRef.current);
  }, []);

  const handleClose = useCallback(() => {
    cleanupScanner();
    onClose();
  }, [cleanupScanner, onClose]);

  const emitCode = useCallback(
    (raw: string) => {
      const clean = normalizeScannedCode(raw);
      if (!clean || hasDetectedRef.current) return;
      hasDetectedRef.current = true;
      cleanupScanner();
      onDetected(clean);
      onClose();
    },
    [cleanupScanner, onDetected, onClose]
  );

  useEffect(() => {
    if (!open) {
      cleanupScanner();
      setCameraError('');
      setManualCode('');
      setSelectedDeviceId(null);
      hasDetectedRef.current = false;
      return;
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, handleClose, cleanupScanner]);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    hasDetectedRef.current = false;
    setCameraError('');
    setStarting(true);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setStarting(false);
      setCameraError('Live camera preview is unavailable here. Enter the barcode manually below.');
      return;
    }

    const reader = new BrowserMultiFormatReader(undefined, 250);
    readerRef.current = reader;

    const startCamera = async () => {
      const videoEl = videoRef.current;
      if (!videoEl || cancelled) return;

      const handleDecodeResult = (
        result: { getText: () => string } | undefined,
        err: unknown
      ) => {
        if (cancelled || hasDetectedRef.current) return;
        if (result) {
          const text = normalizeScannedCode(result.getText());
          if (text) {
            emitCode(text);
          }
          return;
        }
        if (err && !(err instanceof NotFoundException)) {
          // Ignore transient frame-decode errors while streaming
        }
      };

      try {
        if (selectedDeviceId) {
          await reader.decodeFromVideoDevice(selectedDeviceId, videoEl, handleDecodeResult);
        } else {
          try {
            await reader.decodeFromConstraints(
              {
                video: {
                  facingMode: { ideal: 'environment' },
                  width: { ideal: 1280 },
                  height: { ideal: 720 },
                },
                audio: false,
              },
              videoEl,
              handleDecodeResult
            );
          } catch (constraintErr) {
            if (
              constraintErr instanceof Error &&
              (constraintErr.name === 'NotAllowedError' ||
                constraintErr.name === 'PermissionDeniedError' ||
                constraintErr.name === 'NotFoundError' ||
                constraintErr.name === 'DevicesNotFoundError')
            ) {
              throw constraintErr;
            }
            await reader.decodeFromVideoDevice(null, videoEl, handleDecodeResult);
          }
        }

        if (cancelled) {
          cleanupScanner();
          return;
        }

        setStarting(false);
        try {
          const inputs = await reader.listVideoInputDevices();
          if (!cancelled && inputs.length > 0) {
            setDevices(inputs);
          }
        } catch {
          // Device enumeration is optional
        }
      } catch (err) {
        if (!cancelled) {
          setStarting(false);
          setCameraError(mapCameraError(err));
          cleanupScanner();
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      cleanupScanner();
    };
  }, [open, selectedDeviceId, retryNonce, cleanupScanner, emitCode]);

  if (!open) return null;

  const handleSwitchCamera = () => {
    if (devices.length < 2) return;
    const currentIdx = selectedDeviceId
      ? devices.findIndex((d) => d.deviceId === selectedDeviceId)
      : 0;
    const nextIdx = (Math.max(0, currentIdx) + 1) % devices.length;
    setSelectedDeviceId(devices[nextIdx].deviceId);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#0F172A]/75 backdrop-blur-[2px] p-0 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full sm:max-w-md bg-white border border-[#E2E8F0] rounded-t-[28px] sm:rounded-[28px] shadow-capsule overflow-hidden flex flex-col max-h-[94dvh]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#EEF2F6] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
              <ScanLine size={20} strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <h2 className="text-[16px] font-bold tracking-[-0.015em] text-[#0F172A] truncate">
                {title}
              </h2>
              <p className="text-[12px] text-[#64748B] truncate">{subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {devices.length > 1 && (
              <button
                type="button"
                onClick={handleSwitchCamera}
                aria-label="Switch camera"
                title="Switch camera"
                className="w-11 h-11 rounded-full flex items-center justify-center text-[#475569] hover:text-[#2563EB] hover:bg-[#EFF6FF] transition-colors"
              >
                <SwitchCamera size={19} strokeWidth={1.9} />
              </button>
            )}
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close scanner"
              className="w-11 h-11 rounded-full flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors"
            >
              <X size={20} strokeWidth={2} />
            </button>
          </div>
        </div>

        {/* Camera Viewfinder */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          <div className="relative w-full aspect-[4/3] sm:aspect-[16/10] bg-[#0F172A] rounded-[20px] overflow-hidden border border-[#1E293B]">
            <video
              ref={videoRef}
              muted
              playsInline
              autoPlay
              className="w-full h-full object-cover"
            />

            {/* Reticle overlay */}
            {!cameraError && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6">
                <div className="relative w-full max-w-[260px] h-32 rounded-2xl border-2 border-white/75 shadow-[0_0_0_9999px_rgba(15,23,42,0.38)]">
                  <span className="absolute -top-0.5 -left-0.5 w-5 h-5 border-t-4 border-l-4 border-[#3B82F6] rounded-tl-xl" />
                  <span className="absolute -top-0.5 -right-0.5 w-5 h-5 border-t-4 border-r-4 border-[#3B82F6] rounded-tr-xl" />
                  <span className="absolute -bottom-0.5 -left-0.5 w-5 h-5 border-b-4 border-l-4 border-[#3B82F6] rounded-bl-xl" />
                  <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 border-b-4 border-r-4 border-[#3B82F6] rounded-br-xl" />
                  <div className="absolute inset-x-3 top-1/2 -translate-y-1/2 h-0.5 bg-[#60A5FA]/90 shadow-[0_0_8px_#60A5FA]" />
                </div>
                <span className="mt-3 px-3 py-1 rounded-full bg-[#0F172A]/75 text-white text-[11.5px] font-medium">
                  {starting ? 'Starting rear camera…' : 'Align barcode inside frame'}
                </span>
              </div>
            )}

            {/* Camera Error Fallback */}
            {cameraError && (
              <div className="absolute inset-0 bg-[#F8FAFC] flex flex-col items-center justify-center text-center p-5 gap-3">
                <span className="w-12 h-12 rounded-2xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center">
                  <Camera size={22} strokeWidth={1.85} />
                </span>
                <p className="text-[13px] text-[#334155] leading-relaxed max-w-xs">
                  {cameraError}
                </p>
                <button
                  type="button"
                  onClick={() => setRetryNonce((n) => n + 1)}
                  className="inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded-full text-[13px] font-semibold bg-white border border-[#E2E8F0] text-[#0F172A] hover:bg-[#EFF6FF] hover:text-[#2563EB]"
                >
                  <RefreshCw size={14} strokeWidth={2} />
                  Retry Camera
                </button>
              </div>
            )}
          </div>

          {/* Manual fallback input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              emitCode(manualCode);
            }}
            className="space-y-2"
          >
            <label
              htmlFor="manual-barcode-input"
              className="block text-[12px] font-semibold text-[#475569]"
            >
              Or enter barcode manually
            </label>
            <div className="flex items-center gap-2">
              <input
                id="manual-barcode-input"
                type="text"
                inputMode="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Type or paste barcode / SKU..."
                className="flex-1 min-w-0 h-11 px-3.5 text-[14px] font-mono text-[#0F172A] bg-white border border-[#E2E8F0] rounded-[12px] outline-none focus:border-[#2563EB] focus:shadow-[0_0_0_3px_rgba(37,99,235,0.2)] placeholder:text-[#94A3B8]"
              />
              <button
                type="submit"
                disabled={!normalizeScannedCode(manualCode)}
                className="inline-flex items-center justify-center px-4 h-11 text-[13px] font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-45 disabled:cursor-not-allowed rounded-full whitespace-nowrap shrink-0"
              >
                Use Code
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
