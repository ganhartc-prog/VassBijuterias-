import React, { useEffect, useState } from 'react';
import { BrandLogoSvg } from '../assets/BrandLogos';

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  priority?: boolean;
}

export function SafeImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackTitle,
  priority = false,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [src]);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center champagne-texture text-[#50382D] p-4 text-center ${className}`}
      >
        <BrandLogoSvg variant="emblem" className="w-16 h-14 opacity-80" />
        {fallbackTitle && (
          <span className="mt-2 font-editorial italic text-sm text-[#50382D]">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  const webpSrc =
    src.startsWith('/src/assets/images/') && /\.jpg$/i.test(src)
      ? src.replace(/\.jpg$/i, '.webp')
      : null;

  const imgElement = (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onLoad={() => setLoaded(true)}
      onError={() => setFailed(true)}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : undefined}
      decoding="async"
      className={`${className} transition-opacity duration-300 ${
        loaded || priority ? 'opacity-100' : 'opacity-0'
      }`}
    />
  );

  if (webpSrc) {
    return (
      <picture className="contents">
        <source srcSet={webpSrc} type="image/webp" />
        {imgElement}
      </picture>
    );
  }

  return imgElement;
}
