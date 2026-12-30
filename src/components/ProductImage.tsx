import React, { useEffect, useState } from 'react';
import { Package } from 'lucide-react';
import { sanitizeProductImageUrl } from '../lib/validation';
import { cn } from '../lib/utils';

export function ProductImage({
  src,
  alt,
  className,
  imgClassName,
  iconSize = 18,
}: {
  src?: string;
  alt: string;
  className?: string;
  imgClassName?: string;
  iconSize?: number;
}) {
  const safeSrc = sanitizeProductImageUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [safeSrc]);

  const showFallback = !safeSrc || failed;

  return (
    <div
      className={cn(
        'relative overflow-hidden bg-[#F8FAFC] flex items-center justify-center select-none',
        className
      )}
    >
      {showFallback ? (
        <Package
          size={iconSize}
          strokeWidth={1.65}
          className="text-[#94A3B8] shrink-0"
          aria-hidden="true"
        />
      ) : (
        <img
          src={safeSrc}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className={cn('w-full h-full object-cover', imgClassName)}
        />
      )}
    </div>
  );
}
