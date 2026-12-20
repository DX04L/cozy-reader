import '@/i18n/i18n';
import { useCallback } from 'react';
import { useTranslation as _useTranslation } from 'react-i18next';
import { localizeProductBrand } from '@/utils/productBrand';

export type TranslationFunc = (key: string, options?: Record<string, number | string>) => string;

export const useTranslation = (namespace: string = 'translation') => {
  const { t } = _useTranslation(namespace);

  return useCallback(
    (key: string, options = {}) => {
      const message = t(key, { defaultValue: key, ...options });
      return localizeProductBrand(key, message);
    },
    [t],
  );
};
