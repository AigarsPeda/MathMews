import reviews from '@/data/everyday-reviews.json';
import type { EverydayModel } from '@/types/everyday';
import type { LearningText } from '@/types/curriculum';
import type { AppLocale } from '@/types/locale';

type Review = { prompt: LearningText; explanation: LearningText; choices: LearningText[]; correctIndex: number; model?: Omit<EverydayModel, 'label'> & { label: LearningText; title?: LearningText; names?: LearningText[]; rows?: { name: LearningText }[] } };
const catalog = reviews as unknown as Record<string, Review[]>;
export function getEverydayReview(lessonId: string, day: number) {
  const variants = catalog[lessonId];
  if (!variants) return undefined;
  const review = variants[((day % variants.length) + variants.length) % variants.length];
  const { model, ...words } = review;
  const localized = { ...words, choices: review.choices.map(text => text.en),
    localizedChoices: Object.fromEntries((['en', 'lv', 'ru'] as const).map(locale => [locale, review.choices.map(text => text[locale])])) as Record<AppLocale, string[]> };
  // Some reviews, such as number patterns, are complete in words and have no diagram.
  if (!model) return localized;
  return { ...localized,
    models: Object.fromEntries((['en', 'lv', 'ru'] as const).map(locale => [locale, { ...model, label: model.label[locale],
      ...(model.title && { title: model.title[locale] }), ...(model.names && { names: model.names.map(name => name[locale]) }),
      ...(model.rows && { rows: model.rows.map(row => ({ ...row, name: row.name[locale] })) }) }])) as Record<AppLocale, EverydayModel> };
}
