import React from 'react';
import { useSepratorTheme } from '../context/ThemeContext';
import { WALLPAPER_OPTIONS } from '../data/themes';

export const WallpaperLayer: React.FC = () => {
  const { tokens } = useSepratorTheme();

  const option = WALLPAPER_OPTIONS.find((w) => w.id === tokens.wallpaperId);
  const imageUrl =
    tokens.wallpaperId === 'custom' ? tokens.customWallpaperUrl.trim() : option?.url ?? null;

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      {imageUrl ? (
        <img
          src={imageUrl}
          alt=""
          className="h-full w-full scale-105 object-cover transition-[filter] duration-300"
          style={{ filter: `blur(${tokens.wallpaperBlurPx}px)` }}
        />
      ) : (
        <div
          className="h-full w-full"
          style={{
            background:
              'radial-gradient(ellipse 80% 50% at 20% 0%, rgba(99,102,241,0.18), transparent 60%), radial-gradient(ellipse 60% 45% at 85% 10%, rgba(34,211,238,0.12), transparent 55%), var(--seprator-background)',
          }}
        />
      )}
      <div
        className="absolute inset-0 transition-opacity duration-200"
        style={{
          backgroundColor: tokens.background,
          opacity: tokens.dimOpacity / 100,
        }}
      />
    </div>
  );
};
