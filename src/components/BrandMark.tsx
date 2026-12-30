import React, { useState } from 'react';
import bilvuzIconUrl from '../assets/images/bilvuz_icon.png';
import bilvuzIconRedUrl from '../assets/images/bilvuz_icon_red.png';
import { cn } from '../lib/utils';

export function BrandMark({
  className = 'w-9 h-9 rounded-[12px]',
  alt = 'Billvuz icon',
}: {
  className?: string;
  alt?: string;
}) {
  const [imgError, setImgError] = useState(false);

  if (imgError) {
    return (
      <span
        aria-label={alt}
        className={cn(
          'brand-mark-shell bg-[#2563EB] text-white flex items-center justify-center shrink-0 overflow-hidden shadow-[0_6px_16px_rgba(37,99,235,0.28)]',
          className
        )}
      >
        <svg viewBox="0 0 64 64" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
          <path
            d="M16 14H40L48 22L30 40H42C45.5 40 48 42.5 48 46C48 49.5 45.5 52 42 52H16V37L34 19H23V31L16 38V14Z"
            fill="currentColor"
          />
        </svg>
      </span>
    );
  }

  return (
    <span
      className={cn(
        'brand-mark-shell bg-[#2563EB] flex items-center justify-center shrink-0 overflow-hidden shadow-[0_6px_16px_rgba(37,99,235,0.26)]',
        className
      )}
    >
      <img
        src={bilvuzIconUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="brand-mark-blue w-full h-full object-cover scale-[1.08]"
      />
      <img
        src={bilvuzIconRedUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="brand-mark-red w-full h-full object-cover scale-[1.08]"
      />
    </span>
  );
}
