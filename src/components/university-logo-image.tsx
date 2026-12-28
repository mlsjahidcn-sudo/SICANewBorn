'use client';

import Image from 'next/image';
import { GraduationCap } from 'lucide-react';
import { useState } from 'react';
import { resolveUniversityLogo } from '@/lib/university-logo-source';

interface UniversityLogoImageProps {
  src?: string | null;
  alt: string;
  size: number;
  className?: string;
  sizes?: string;
}

/** Render precompressed logos directly; degrade to a neutral icon on failure. */
export function UniversityLogoImage({ src, alt, size, className = '', sizes }: UniversityLogoImageProps) {
  const resolved = resolveUniversityLogo(src);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (!resolved || failedSrc === resolved.src) {
    return <span className={`inline-flex items-center justify-center ${className}`} aria-hidden="true">
      <GraduationCap className="size-5 text-[#1B2A4A]" />
    </span>;
  }
  return (
    <Image
      src={resolved.src}
      alt={alt}
      width={size}
      height={size}
      sizes={sizes ?? `${size}px`}
      loading="lazy"
      unoptimized={resolved.unoptimized}
      className={className}
      onError={() => setFailedSrc(resolved.src)}
    />
  );
}
