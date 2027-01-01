import { useEffect, useState } from 'react';

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackName = 'BNI',
  demoSrc,
}: {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackName?: string;
  demoSrc?: string;
}) {
  const [failed, setFailed] = useState(false);

  // Reset error state whenever the image source changes (e.g. after uploading a new photo)
  useEffect(() => {
    setFailed(false);
  }, [src]);

  const effectiveSrc = !failed && src ? src : demoSrc || null;

  const initials =
    fallbackName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'BM';

  if (!effectiveSrc || (failed && !demoSrc)) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-[#1F2937] to-[#374151] text-white font-semibold select-none ${className}`}
        aria-label={alt}
      >
        <span className="tracking-wide" style={{ fontFamily: 'var(--font-display)' }}>
          {initials}
        </span>
      </div>
    );
  }

  return (
    <img
      src={effectiveSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => {
        if (!failed) setFailed(true);
      }}
      className={className}
    />
  );
}
