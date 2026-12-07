import React, { useEffect, useState } from 'react';
import { resolveLogoUrl } from '../utils/paths';

export interface BrandLogoProps {
  src?: string | null;
  alt?: string;
  className?: string;
  sizeClassName?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  src,
  alt = 'Seprator',
  className = '',
  sizeClassName = 'h-7 w-7 sm:h-8 sm:w-8',
}) => {
  const resolved = resolveLogoUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolved]);

  if (failed) {
    return (
      <svg
        viewBox="0 0 64 64"
        fill="none"
        aria-label={alt}
        className={`${sizeClassName} shrink-0 ${className}`.trim()}
      >
        <rect x="4" y="4" width="56" height="56" rx="14" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeOpacity="0.35" strokeWidth="2.5" />
        <path
          d="M21 23C21 19.6863 23.6863 17 27 17H42V24H28C26.8954 24 26 24.8954 26 26C26 27.1046 26.8954 28 28 28H37C40.866 28 44 31.134 44 35V39C44 43.4183 40.4183 47 36 47H20V40H35C36.6569 40 38 38.6569 38 37C38 35.3431 36.6569 34 35 34H27C23.6863 34 21 31.3137 21 28V23Z"
          fill="currentColor"
        />
      </svg>
    );
  }

  return (
    <img
      src={resolved}
      alt={alt}
      onError={() => setFailed(true)}
      className={`${sizeClassName} shrink-0 object-contain ${className}`.trim()}
    />
  );
};
