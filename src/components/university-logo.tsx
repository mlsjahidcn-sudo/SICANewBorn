'use client';

import { UniversityLogoImage } from '@/components/university-logo-image';

interface UniversityLogoProps {
  src: string;
  variant?: 'card' | 'detail' | 'directory' | 'sidebar';
  className?: string;
}

export default function UniversityLogo({ src, variant = 'card', className = '' }: UniversityLogoProps) {
  if (!src) return null;

  const isCard = variant === 'card';
  const isDirectory = variant === 'directory';
  const isSidebar = variant === 'sidebar';
  // Card logos sit on listing cards. Detail logos are a square white plate.
  // Directory logos stay circular overlays. Sidebar logos are the small plate
  // used beside a university name.
  const size = isCard ? 48 : isSidebar ? 48 : 88;

  return (
    <div
      className={[
        isCard
          ? 'absolute bg-white border-2 border-white shadow-2xl flex items-center justify-center z-50 left-4 -bottom-8 h-16 w-16'
          : isDirectory
            ? 'absolute bg-white flex items-center justify-center z-50 left-4 -bottom-8 h-16 w-16 rounded-full overflow-hidden'
            : isSidebar
              ? 'bg-white border border-gray-200 flex items-center justify-center shrink-0 h-12 w-12 overflow-hidden'
              : 'bg-white flex items-center justify-center shrink-0 h-20 w-20 overflow-hidden',
        className,
      ].join(' ')}
    >
      <UniversityLogoImage
        src={src}
        alt="University logo"
        size={size}
        sizes={isCard || isSidebar ? '48px' : isDirectory ? '64px' : '88px'}
        className={
          isCard
            ? 'h-12 w-12 object-contain'
            : isDirectory
              ? 'h-full w-full object-contain'
              : isSidebar
                ? 'h-9 w-9 object-contain'
                : 'h-14 w-14 object-contain'
        }
      />
    </div>
  );
}
