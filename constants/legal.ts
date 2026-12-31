// Public contact details shared by the app and the static website.
export const PUBLISHER_NAME = process.env.EXPO_PUBLIC_PUBLISHER_NAME?.trim() || 'Aigars Pēda';
export const PRIVACY_POLICY_URL = process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL?.trim() || '';

export const SUPPORT_EMAIL = process.env.EXPO_PUBLIC_SUPPORT_EMAIL?.trim() || 'aigarspeda@gmail.com';

export const PRIVACY_POLICY_LAST_UPDATED = "2026-12-26";

/** Leave custom URLs alone. The Pages site keeps the English version at its root. */
export function privacyPolicyUrl(locale: 'en' | 'lv' | 'ru') {
  const root = 'https://aigarspeda.github.io/MathMews/';
  if (locale === 'en' || PRIVACY_POLICY_URL !== root + 'privacy.html') return PRIVACY_POLICY_URL;
  return root + locale + '/privacy.html';
}
