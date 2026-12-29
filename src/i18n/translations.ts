import type { Locale, TranslationMap } from './translations/types';
import { inspectionTranslations } from './translations/inspection';
import { fieldWorkTranslations } from './translations/fieldWork';
import { uploadsTranslations } from './translations/uploads';
import { assetsTranslations } from './translations/assets';
import { reportingTranslations } from './translations/reporting';
import { commonTranslations } from './translations/common';

export type { Locale } from './translations/types';

export const translations: TranslationMap = {
  ...inspectionTranslations,
  ...fieldWorkTranslations,
  ...uploadsTranslations,
  ...assetsTranslations,
  ...reportingTranslations,
  ...commonTranslations,
};
