import React from 'react';
import Barcode from 'react-barcode';
import { detectBarcodeFormat, isBarcodePrintable, normalizeScannedCode } from '../lib/barcode';

interface BoundaryProps {
  children: React.ReactNode;
  fallbackText: string;
}

interface BoundaryState {
  failed: boolean;
}

class BarcodeRenderGuard extends React.Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { failed: false };

  static getDerivedStateFromError(): BoundaryState {
    return { failed: true };
  }

  componentDidUpdate(prevProps: BoundaryProps) {
    if (prevProps.fallbackText !== this.props.fallbackText && this.state.failed) {
      this.setState({ failed: false });
    }
  }

  render() {
    if (this.state.failed) {
      return (
        <p className="text-[11px] text-[#DC2626] font-mono py-2 px-3 bg-[#FEF2F2] rounded-lg">
          Unable to render barcode: {this.props.fallbackText}
        </p>
      );
    }
    return this.props.children;
  }
}

export function BarcodePreview({
  value,
  height = 42,
  width = 1.5,
  fontSize = 11,
  displayValue = true,
  margin = 4,
}: {
  value: string;
  height?: number;
  width?: number;
  fontSize?: number;
  displayValue?: boolean;
  margin?: number;
}) {
  const clean = normalizeScannedCode(value);
  if (!clean) {
    return (
      <p className="text-[11px] text-[#94A3B8] py-2">No barcode value</p>
    );
  }
  if (!isBarcodePrintable(clean)) {
    return (
      <p className="text-[11px] text-[#D97706] py-2 px-3 bg-[#FFFBEB] rounded-lg">
        Unsupported characters for barcode printing.
      </p>
    );
  }

  const format = detectBarcodeFormat(clean);
  return (
    <BarcodeRenderGuard fallbackText={`${format}:${clean}`}>
      <div className="inline-flex items-center justify-center bg-white max-w-full overflow-hidden">
        <Barcode
          value={clean}
          format={format}
          height={height}
          width={width}
          fontSize={fontSize}
          displayValue={displayValue}
          margin={margin}
          background="#FFFFFF"
          lineColor="#000000"
        />
      </div>
    </BarcodeRenderGuard>
  );
}
