import type { SupportedLanguage } from '../types';
import { en, type TranslationSchema } from './en';
import { te } from './te';
import { hi } from './hi';
import { kn } from './kn';

export const LANGUAGE_OPTIONS: Array<{ code: SupportedLanguage; label: string; nativeLabel: string }> = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'kn', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ' },
];

export const UI_COPY: Record<SupportedLanguage, TranslationSchema> = {
  en,
  te,
  hi,
  kn,
};

export function isSupportedLanguage(val: unknown): val is SupportedLanguage {
  return val === 'en' || val === 'te' || val === 'hi' || val === 'kn';
}

export function getCopy(language: SupportedLanguage | string | undefined): TranslationSchema {
  return isSupportedLanguage(language) ? UI_COPY[language] : UI_COPY.en;
}

export function formatMessage(
  template: string,
  vars: Record<string, string | number>
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in vars ? String(vars[key]) : `{${key}}`
  );
}
