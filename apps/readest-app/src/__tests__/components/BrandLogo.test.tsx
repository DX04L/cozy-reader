// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

const theme = vi.hoisted(() => ({ isDarkMode: false }));
vi.mock('@/store/themeStore', () => ({
  useThemeStore: (select: (state: typeof theme) => unknown) => select(theme),
}));
vi.mock('next/image', () => ({
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

import BrandLogo from '@/components/BrandLogo';

afterEach(cleanup);

describe('Cozy Reader logo', () => {
  it('switches the approved logo with the in-app theme', () => {
    theme.isDarkMode = false;
    const { rerender } = render(<BrandLogo alt='Cozy Reader' width={64} height={64} />);
    expect(screen.getByRole('img').getAttribute('src')).toBe('/icon.svg');
    theme.isDarkMode = true;
    rerender(<BrandLogo alt='Cozy Reader' width={64} height={64} />);
    expect(screen.getByRole('img').getAttribute('src')).toBe('/icon-dark.svg');
  });
});
