'use client';

import Image, { type ImageProps } from 'next/image';
import { useThemeStore } from '@/store/themeStore';

type BrandLogoProps = Omit<ImageProps, 'src'>;

// The existing approved marks follow the app theme, not the OS preference.
export default function BrandLogo(props: BrandLogoProps) {
  const isDarkMode = useThemeStore((state) => state.isDarkMode);
  return <Image {...props} src={isDarkMode ? '/icon-dark.svg' : '/icon.svg'} />;
}
