'use client';
import { UniversityLogoImage } from '@/components/university-logo-image';
export function CityLogo({ src, name }: { src: string; name: string }): React.JSX.Element {
  return <span className="flex size-12 shrink-0 items-center justify-center border border-gray-200 bg-white">
    <UniversityLogoImage src={src} alt={name} size={40} sizes="40px" className="size-10 object-contain" />
  </span>;
}
