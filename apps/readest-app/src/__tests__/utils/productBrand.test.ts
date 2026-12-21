import { describe, expect, it } from 'vitest';
import { localizeProductBrand } from '@/utils/productBrand';

describe('Cozy Reader display branding', () => {
  it('rebrands translated product labels and untranslated English fallback', () => {
    expect(localizeProductBrand('About Readest', '關於 Readest')).toBe('關於 Cozy Reader');
    expect(localizeProductBrand('Opening Readest...', 'Opening Readest...')).toBe(
      'Opening Cozy Reader...',
    );
  });
  it('does not rename an unrelated book or actual external provider', () => {
    expect(localizeProductBrand('Open {{title}}', 'Open Readest')).toBe('Open Readest');
    expect(localizeProductBrand('Readest Cloud', 'Readest Cloud')).toBe('Readest Cloud');
    expect(
      localizeProductBrand(
        'Modified from Readest by the Cozy Reader project (2026-12-21).',
        'Cozy Reader 專案基於 Readest 修改',
      ),
    ).toContain('Readest');
  });
});
