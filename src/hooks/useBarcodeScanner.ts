import { useEffect, useRef } from 'react';
import { normalizeScannedCode } from '../lib/barcode';

interface UseBarcodeScannerOptions {
  enabled?: boolean;
  minLength?: number;
  maxGapMs?: number;
  onScan: (code: string) => void;
}

/**
 * Listens for rapid HID keyboard-wedge bursts emitted by USB or Bluetooth
 * handheld barcode scanners ending with Enter, without interfering with normal
 * human typing in form fields, notes, or price inputs.
 */
export function useBarcodeScanner({
  enabled = true,
  minLength = 4,
  maxGapMs = 65,
  onScan,
}: UseBarcodeScannerOptions) {
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    let buffer = '';
    let lastKeyTime = 0;
    let resetTimer: number | null = null;

    const clearBuffer = () => {
      buffer = '';
      lastKeyTime = 0;
      if (resetTimer !== null) {
        window.clearTimeout(resetTimer);
        resetTimer = null;
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toUpperCase() || '';
      const isEditable =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(target?.isContentEditable);

      // Let normal form controls handle typing; scanner-focused inputs handle Enter directly
      if (isEditable) {
        clearBuffer();
        return;
      }

      const now = Date.now();
      const gap = lastKeyTime > 0 ? now - lastKeyTime : 0;

      if (e.key === 'Enter') {
        if (buffer.length >= minLength && gap <= maxGapMs * 2) {
          const code = normalizeScannedCode(buffer);
          clearBuffer();
          if (code.length >= minLength) {
            e.preventDefault();
            onScanRef.current(code);
          }
        } else {
          clearBuffer();
        }
        return;
      }

      if (e.key.length !== 1) return;

      if (lastKeyTime > 0 && gap > maxGapMs) {
        buffer = e.key;
      } else {
        buffer += e.key;
      }
      lastKeyTime = now;

      if (resetTimer !== null) window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(clearBuffer, Math.max(180, maxGapMs * 3));
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      clearBuffer();
    };
  }, [enabled, minLength, maxGapMs]);
}
